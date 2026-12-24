import { Prisma } from "@/generated/prisma/client";
import type {
  PopulationEligibility,
  SalaryComponentType,
} from "@/generated/prisma/client";
import {
  calculateBpjs,
  type BpjsCategory,
  type BpjsRates,
} from "@/lib/payroll/calc/bpjs";
import {
  decimalString,
  roundHalfUp,
  sumDecimals,
  toDecimal,
  type MoneyInput,
} from "@/lib/payroll/calc/money";
import {
  calculatePph21,
  type PtkpTable,
  type TaxMethod,
  type TerBracket,
} from "@/lib/payroll/calc/pph21";
import {
  calculateProration,
  dateKey,
  toUtcDate,
  type DateInput,
  type ProrationMethod,
  type ProrationResult,
} from "@/lib/payroll/calc/proration";
import type { CalcTrace } from "@/lib/payroll/calc/types";

const DEFAULT_WORKING_WEEK = [1, 2, 3, 4, 5] as const;

export type PayrollComponentDefinition = {
  id?: string | null;
  code: string;
  name?: string;
  type: SalaryComponentType;
  taxable?: boolean;
  defaultAmount?: MoneyInput | null;
  bpjsCategory?: string | null;
  pph21Flag?: boolean;
};

export type AmountEntry = {
  code?: string;
  amount: MoneyInput;
  taxable?: boolean;
};

export type AllowanceSource =
  Record<string, MoneyInput> | readonly AmountEntry[];

export type CompensationSegmentInput = {
  effectiveFrom: DateInput;
  effectiveTo?: DateInput | null;
  baseSalary: MoneyInput;
  allowances?: AllowanceSource | null;
};

export type PayrollEmployeeInput = {
  employeeId: string;
  eligibility?: PopulationEligibility;
  employmentStartDate: DateInput;
  employmentEndDate?: DateInput | null;
  segments?: readonly CompensationSegmentInput[];
  baseSalary?: MoneyInput;
  allowances?: AllowanceSource | null;
  bonus?: AllowanceSource | null;
  otherDeductions?: AllowanceSource | null;
  unpaidLeaveDays?: MoneyInput;
  ptkpStatus?: string | null;
  components: readonly PayrollComponentDefinition[];
  periodStart: DateInput;
  periodEnd: DateInput;
  prorationMethod?: ProrationMethod;
  taxMethod?: TaxMethod;
  workingWeek?: readonly number[];
  holidays?: readonly string[];
  bpjsRates?: BpjsRates | null;
  terTable?: readonly TerBracket[] | null;
  ptkpTable?: PtkpTable | null;
};

export type PayrollCalcItem = {
  componentId: string | null;
  componentCode: string;
  type: SalaryComponentType;
  amount: Prisma.Decimal;
  taxable: boolean | null;
  prorationFlag: boolean;
  trace: CalcTrace;
};

export type PayrollEmployeeResult = {
  employeeId: string;
  eligibility: PopulationEligibility;
  items: PayrollCalcItem[];
  gross: Prisma.Decimal;
  deductions: Prisma.Decimal;
  net: Prisma.Decimal;
  employerCost: Prisma.Decimal;
  totalEmployerCost: Prisma.Decimal;
  traces: {
    gross: CalcTrace;
    net: CalcTrace;
    employerCost: CalcTrace;
    totalEmployerCost: CalcTrace;
  };
};

export type PayrollRunCalcInput = {
  employees: readonly PayrollEmployeeInput[];
};

export type PayrollRunCalcResult = {
  employees: PayrollEmployeeResult[];
  totals: {
    employeeCount: number;
    totalGross: Prisma.Decimal;
    totalNet: Prisma.Decimal;
    totalEmployerCost: Prisma.Decimal;
  };
};

type NormalizedEntry = {
  code: string;
  component: PayrollComponentDefinition | null;
  amount: Prisma.Decimal;
  taxable?: boolean;
};

function snakeUpper(value: string): string {
  return value
    .replace(/[^A-Za-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .toUpperCase();
}

function normalizeCategory(value: string | null | undefined): string {
  return (value ?? "").trim().toUpperCase();
}

function resolveComponent(
  components: readonly PayrollComponentDefinition[],
  rawKey: string,
  type: SalaryComponentType,
  fallbackPrefix: string,
): { code: string; component: PayrollComponentDefinition | null } {
  const upper = snakeUpper(rawKey);
  const exact = components.find(
    (component) => snakeUpper(component.code) === upper,
  );
  if (exact) return { code: exact.code, component: exact };
  const allowanceMatch = components.find(
    (component) =>
      component.type === type &&
      snakeUpper(component.code) === `${fallbackPrefix}_${upper}`,
  );
  if (allowanceMatch) {
    return { code: allowanceMatch.code, component: allowanceMatch };
  }
  const suffixMatch = components.find(
    (component) =>
      component.type === type &&
      snakeUpper(component.code).endsWith(`_${upper}`),
  );
  if (suffixMatch) {
    return { code: suffixMatch.code, component: suffixMatch };
  }
  return { code: `${fallbackPrefix}_${upper}`, component: null };
}

function entriesFromSource(
  source: AllowanceSource | null | undefined,
): Array<{ code?: string; amount: MoneyInput; taxable?: boolean }> {
  if (!source) return [];
  if (Array.isArray(source)) {
    return (source as readonly AmountEntry[]).map((entry) => ({
      code: entry.code,
      amount: entry.amount,
      taxable: entry.taxable,
    }));
  }
  return Object.entries(source as Record<string, MoneyInput>).map(
    ([code, amount]) => ({ code, amount }),
  );
}

function normalizeEntries(
  source: AllowanceSource | null | undefined,
  components: readonly PayrollComponentDefinition[],
  type: SalaryComponentType,
  fallbackPrefix: string,
  defaultCode: string,
): NormalizedEntry[] {
  return entriesFromSource(source).map((entry) => {
    const resolved = resolveComponent(
      components,
      entry.code ?? defaultCode,
      type,
      fallbackPrefix,
    );
    return {
      code: resolved.code,
      component: resolved.component,
      amount: toDecimal(entry.amount),
      taxable: entry.taxable,
    };
  });
}

function defaultComponentEntries(
  components: readonly PayrollComponentDefinition[],
  type: SalaryComponentType,
): NormalizedEntry[] {
  return components
    .filter((component) => {
      if (component.type !== type) return false;
      if (component.pph21Flag || normalizeCategory(component.bpjsCategory)) {
        return false;
      }
      if (snakeUpper(component.code) === "BASIC") return false;
      if (
        component.defaultAmount === null ||
        component.defaultAmount === undefined
      ) {
        return false;
      }
      return toDecimal(component.defaultAmount).greaterThan(0);
    })
    .map((component) => ({
      code: component.code,
      component,
      amount: toDecimal(component.defaultAmount as MoneyInput),
      taxable: component.taxable,
    }));
}

function findBpjsComponent(
  components: readonly PayrollComponentDefinition[],
  type: SalaryComponentType,
  category: BpjsCategory,
): PayrollComponentDefinition | null {
  return (
    components.find(
      (component) =>
        component.type === type &&
        normalizeCategory(component.bpjsCategory) === category,
    ) ?? null
  );
}

function bpjsShortCode(category: BpjsCategory): string {
  return category === "KESEHATAN" ? "KES" : category;
}

/**
 * Pure payroll calculation engine core. Produces one PayrollItem-equivalent
 * row per component with an explainable trace (formula/inputs/result).
 * Every monetary result is Decimal rounded half-up to 2 decimals.
 */
export function calculateEmployeePay(
  input: PayrollEmployeeInput,
): PayrollEmployeeResult {
  const periodStart = toUtcDate(input.periodStart);
  const periodEnd = toUtcDate(input.periodEnd);
  const employmentStart = toUtcDate(input.employmentStartDate);
  const employmentEnd = input.employmentEndDate
    ? toUtcDate(input.employmentEndDate)
    : null;
  const method: ProrationMethod = input.prorationMethod ?? "WORKING_DAYS";
  const workingWeek = input.workingWeek ?? DEFAULT_WORKING_WEEK;
  const holidays = input.holidays ?? [];
  const components = input.components;

  const rawSegments: CompensationSegmentInput[] =
    input.segments && input.segments.length > 0
      ? [...input.segments]
      : input.baseSalary !== undefined
        ? [
            {
              effectiveFrom: input.employmentStartDate,
              effectiveTo: input.employmentEndDate ?? null,
              baseSalary: input.baseSalary,
              allowances: input.allowances ?? null,
            },
          ]
        : [];
  if (rawSegments.length === 0) {
    throw new RangeError("Payroll calculation requires compensation input.");
  }

  const unpaidLeaveDays = toDecimal(input.unpaidLeaveDays ?? 0);
  if (unpaidLeaveDays.isNegative()) {
    throw new RangeError("unpaidLeaveDays must not be negative.");
  }

  const employmentLimitEnd = employmentEnd ?? periodEnd;
  type EngineSegment = {
    effectiveFrom: Date;
    effectiveTo: Date;
    baseSalary: Prisma.Decimal;
    allowances: AllowanceSource | null | undefined;
    rawProration: ProrationResult;
    finalProration: ProrationResult;
    unpaidLeaveDays: Prisma.Decimal;
  };
  const segments: EngineSegment[] = [];
  for (const segment of rawSegments) {
    const rawFrom = toUtcDate(segment.effectiveFrom);
    const rawTo = segment.effectiveTo
      ? toUtcDate(segment.effectiveTo)
      : employmentLimitEnd;
    const effectiveFrom =
      rawFrom.getTime() < employmentStart.getTime() ? employmentStart : rawFrom;
    const effectiveTo =
      rawTo.getTime() > employmentLimitEnd.getTime()
        ? employmentLimitEnd
        : rawTo;
    if (effectiveTo.getTime() < effectiveFrom.getTime()) continue;
    const rawProration = calculateProration({
      base: segment.baseSalary,
      startDate: effectiveFrom,
      endDate: effectiveTo,
      periodStart,
      periodEnd,
      method,
      workingWeek,
      holidays,
      unpaidLeaveDays: 0,
    });
    segments.push({
      effectiveFrom,
      effectiveTo,
      baseSalary: toDecimal(segment.baseSalary),
      allowances: segment.allowances,
      rawProration,
      finalProration: rawProration,
      unpaidLeaveDays: new Prisma.Decimal(0),
    });
  }

  // Unpaid leave days reduce the newest segment first so the sum of segment
  // proration remains deterministic and each segment trace stays exact.
  let remainingUnpaid = unpaidLeaveDays;
  for (
    let index = segments.length - 1;
    index >= 0 && remainingUnpaid.greaterThan(0);
    index -= 1
  ) {
    const segment = segments[index];
    if (!segment) continue;
    const rawWorked = segment.rawProration.workedDays;
    if (rawWorked.lessThanOrEqualTo(0)) continue;
    const allocated = rawWorked.lessThan(remainingUnpaid)
      ? rawWorked
      : remainingUnpaid;
    segment.unpaidLeaveDays = allocated;
    remainingUnpaid = remainingUnpaid.minus(allocated);
    if (allocated.greaterThan(0)) {
      segment.finalProration = calculateProration({
        base: segment.baseSalary,
        startDate: segment.effectiveFrom,
        endDate: segment.effectiveTo,
        periodStart,
        periodEnd,
        method,
        workingWeek,
        holidays,
        unpaidLeaveDays: allocated,
      });
    }
  }

  const periodWorkingDays =
    segments[0]?.rawProration.periodWorkingDays ??
    calculateProration({
      base: 0,
      startDate: periodStart,
      endDate: periodEnd,
      periodStart,
      periodEnd,
      method,
      workingWeek,
      holidays,
      unpaidLeaveDays: 0,
    }).periodWorkingDays;
  const totalWorkedRaw = segments.reduce(
    (total, segment) => total.plus(segment.rawProration.workedDays),
    new Prisma.Decimal(0),
  );
  const effectiveWorkedClamped = segments.reduce(
    (total, segment) => total.plus(segment.finalProration.workedDays),
    new Prisma.Decimal(0),
  );
  const allocatedUnpaidTotal = segments.reduce(
    (total, segment) => total.plus(segment.unpaidLeaveDays),
    new Prisma.Decimal(0),
  );
  const latestBase =
    segments[segments.length - 1]?.baseSalary ??
    toDecimal(rawSegments[rawSegments.length - 1]?.baseSalary ?? 0);
  const baseAmount = roundHalfUp(
    sumDecimals(segments.map((segment) => segment.finalProration.amount)),
    2,
  );
  const baseProrated =
    segments.length === 0 ||
    segments.some((segment) => segment.finalProration.prorated);

  const items: PayrollCalcItem[] = [];
  const basicComponent =
    components.find(
      (component) =>
        component.type === "EARNING" && snakeUpper(component.code) === "BASIC",
    ) ?? null;
  const baseTrace: CalcTrace =
    segments.length === 1 && segments[0]
      ? {
          ...segments[0].finalProration.trace,
          inputs: {
            ...segments[0].finalProration.trace.inputs,
            eligibility: input.eligibility ?? "ELIGIBLE",
            base: segments[0].baseSalary.toFixed(2),
            rawWorkedDays: segments[0].rawProration.workedDays.toFixed(2),
            unpaidLeaveDays: segments[0].unpaidLeaveDays.toFixed(2),
          },
        }
      : {
          formula: "sum(base_i * workedDays_i / periodWorkingDays)",
          inputs: {
            eligibility: input.eligibility ?? "ELIGIBLE",
            base: latestBase.toFixed(2),
            method,
            workedDays: effectiveWorkedClamped.toFixed(2),
            rawWorkedDays: totalWorkedRaw.toFixed(2),
            periodWorkingDays: periodWorkingDays.toFixed(2),
            periodStart: dateKey(periodStart),
            periodEnd: dateKey(periodEnd),
            unpaidLeaveDays: allocatedUnpaidTotal.toFixed(2),
            segments: segments.map((segment) => ({
              effectiveFrom: dateKey(segment.effectiveFrom),
              effectiveTo: dateKey(segment.effectiveTo),
              baseSalary: segment.baseSalary.toFixed(2),
              rawWorkedDays: segment.rawProration.workedDays.toFixed(2),
              workedDays: segment.finalProration.workedDays.toFixed(2),
              periodWorkingDays:
                segment.finalProration.periodWorkingDays.toFixed(2),
              unpaidLeaveDays: segment.unpaidLeaveDays.toFixed(2),
              amount: decimalString(segment.finalProration.amount),
              result: segment.finalProration.trace.result,
            })),
          },
          result: decimalString(baseAmount),
        };
  items.push({
    componentId: basicComponent?.id ?? null,
    componentCode: basicComponent?.code ?? "BASIC",
    type: "EARNING",
    amount: baseAmount,
    taxable: basicComponent?.taxable ?? true,
    prorationFlag: baseProrated,
    trace: baseTrace,
  });

  // Allowances: explicit compensation allowances replace component defaults.
  const allowanceTotals = new Map<
    string,
    {
      component: PayrollComponentDefinition | null;
      taxable?: boolean;
      segments: Array<{
        segmentIndex: number;
        amount: Prisma.Decimal;
        proration: ProrationResult;
      }>;
    }
  >();
  segments.forEach((segment, segmentIndex) => {
    const hasExplicitAllowances =
      segment.allowances !== null && segment.allowances !== undefined;
    const resolvedEntries = hasExplicitAllowances
      ? normalizeEntries(
          segment.allowances,
          components,
          "EARNING",
          "ALLOWANCE",
          "ALLOWANCE",
        )
      : defaultComponentEntries(components, "EARNING");
    const entriesByCode = new Map<string, NormalizedEntry>();
    for (const entry of resolvedEntries) {
      const existing = entriesByCode.get(entry.code);
      if (existing) {
        existing.amount = existing.amount.plus(entry.amount);
      } else {
        entriesByCode.set(entry.code, { ...entry });
      }
    }
    for (const entry of entriesByCode.values()) {
      let accumulator = allowanceTotals.get(entry.code);
      if (!accumulator) {
        accumulator = {
          component: entry.component,
          taxable: entry.taxable,
          segments: [],
        };
        allowanceTotals.set(entry.code, accumulator);
      }
      const proration = calculateProration({
        base: entry.amount,
        startDate: segment.effectiveFrom,
        endDate: segment.effectiveTo,
        periodStart,
        periodEnd,
        method,
        workingWeek,
        holidays,
        unpaidLeaveDays: segment.unpaidLeaveDays,
      });
      accumulator.segments.push({
        segmentIndex,
        amount: entry.amount,
        proration,
      });
    }
  });
  for (const code of [...allowanceTotals.keys()].sort()) {
    const allowance = allowanceTotals.get(code);
    if (!allowance) continue;
    const amount = roundHalfUp(
      sumDecimals(
        allowance.segments.map((segment) => segment.proration.amount),
      ),
      2,
    );
    const prorationFlag = allowance.segments.some(
      (segment) => segment.proration.prorated,
    );
    const trace: CalcTrace =
      allowance.segments.length === 1 && allowance.segments[0]
        ? {
            formula: "allowance * workedDays / periodWorkingDays",
            inputs: {
              ...allowance.segments[0].proration.trace.inputs,
              allowance: allowance.segments[0].amount.toFixed(2),
              method,
              rawWorkedDays:
                segments[
                  allowance.segments[0].segmentIndex
                ]?.rawProration.workedDays.toFixed(2) ??
                allowance.segments[0].proration.workedDays.toFixed(2),
            },
            result: decimalString(allowance.segments[0].proration.amount),
          }
        : {
            formula: "sum(allowance_i * workedDays_i / periodWorkingDays)",
            inputs: {
              method,
              periodWorkingDays: periodWorkingDays.toFixed(2),
              rawWorkedDays: allowance.segments
                .reduce(
                  (total, segment) =>
                    total.plus(
                      segments[segment.segmentIndex]?.rawProration.workedDays ??
                        segment.proration.workedDays,
                    ),
                  new Prisma.Decimal(0),
                )
                .toFixed(2),
              workedDays: allowance.segments
                .reduce(
                  (total, segment) => total.plus(segment.proration.workedDays),
                  new Prisma.Decimal(0),
                )
                .toFixed(2),
              unpaidLeaveDays: allowance.segments
                .reduce(
                  (total, segment) =>
                    total.plus(
                      segments[segment.segmentIndex]?.unpaidLeaveDays ??
                        new Prisma.Decimal(0),
                    ),
                  new Prisma.Decimal(0),
                )
                .toFixed(2),
              segments: allowance.segments.map((segment) => {
                const resolved = segments[segment.segmentIndex];
                return {
                  effectiveFrom: resolved
                    ? dateKey(resolved.effectiveFrom)
                    : null,
                  effectiveTo: resolved ? dateKey(resolved.effectiveTo) : null,
                  allowance: segment.amount.toFixed(2),
                  rawWorkedDays:
                    resolved?.rawProration.workedDays.toFixed(2) ??
                    segment.proration.workedDays.toFixed(2),
                  workedDays: segment.proration.workedDays.toFixed(2),
                  periodWorkingDays:
                    segment.proration.periodWorkingDays.toFixed(2),
                  unpaidLeaveDays: resolved
                    ? resolved.unpaidLeaveDays.toFixed(2)
                    : "0.00",
                  amount: decimalString(segment.proration.amount),
                  result: segment.proration.trace.result,
                };
              }),
            },
            result: decimalString(amount),
          };
    items.push({
      componentId: allowance.component?.id ?? null,
      componentCode: code,
      type: "EARNING",
      amount,
      taxable: allowance.component?.taxable ?? allowance.taxable ?? true,
      prorationFlag,
      trace,
    });
  }

  if (input.bonus) {
    const bonusEntries = normalizeEntries(
      input.bonus,
      components,
      "EARNING",
      "BONUS",
      "BONUS",
    );
    for (const entry of bonusEntries) {
      const trace: CalcTrace = {
        formula: "bonus amount",
        inputs: { amount: entry.amount.toFixed(2), source: "performance_feed" },
        result: decimalString(roundHalfUp(entry.amount, 2)),
      };
      items.push({
        componentId: entry.component?.id ?? null,
        componentCode: entry.code,
        type: "EARNING",
        amount: roundHalfUp(entry.amount, 2),
        taxable: entry.component?.taxable ?? entry.taxable ?? true,
        prorationFlag: false,
        trace,
      });
    }
  }

  const earnings = items.filter((item) => item.type === "EARNING");
  const gross = roundHalfUp(
    sumDecimals(earnings.map((item) => item.amount)),
    2,
  );

  const bpjs = calculateBpjs({
    base: latestBase,
    rates: input.bpjsRates ?? undefined,
  });
  for (const breakdown of bpjs.items) {
    const short = bpjsShortCode(breakdown.category);
    const employeeComponent = findBpjsComponent(
      components,
      "DEDUCTION",
      breakdown.category,
    );
    items.push({
      componentId: employeeComponent?.id ?? null,
      componentCode: employeeComponent?.code ?? `DEDUCTION_BPJS_${short}`,
      type: "DEDUCTION",
      amount: breakdown.employee,
      taxable: false,
      prorationFlag: false,
      trace: breakdown.employeeTrace,
    });
    const employerComponent = findBpjsComponent(
      components,
      "EMPLOYER_COST",
      breakdown.category,
    );
    items.push({
      componentId: employerComponent?.id ?? null,
      componentCode: employerComponent?.code ?? `EMPLOYER_BPJS_${short}`,
      type: "EMPLOYER_COST",
      amount: breakdown.employer,
      taxable: false,
      prorationFlag: false,
      trace: breakdown.employerTrace,
    });
  }

  const explicitDeductions = entriesFromSource(input.otherDeductions);
  const deductionEntries =
    explicitDeductions.length > 0
      ? normalizeEntries(
          input.otherDeductions,
          components,
          "DEDUCTION",
          "DEDUCTION",
          "OTHER",
        )
      : defaultComponentEntries(components, "DEDUCTION");
  for (const entry of deductionEntries.sort((left, right) =>
    left.code.localeCompare(right.code),
  )) {
    const amount = roundHalfUp(entry.amount, 2);
    const trace: CalcTrace = {
      formula: "deduction amount",
      inputs: { amount: entry.amount.toFixed(2) },
      result: decimalString(amount),
    };
    items.push({
      componentId: entry.component?.id ?? null,
      componentCode: entry.code,
      type: "DEDUCTION",
      amount,
      taxable: entry.component?.taxable ?? entry.taxable ?? false,
      prorationFlag: false,
      trace,
    });
  }

  const pph21 = calculatePph21({
    gross,
    method: input.taxMethod ?? "TER_MONTHLY",
    terTable: input.terTable ?? undefined,
    ptkpStatus: input.ptkpStatus ?? "TK/0",
    ptkpTable: input.ptkpTable ?? undefined,
  });
  const pph21Component =
    components.find(
      (component) =>
        component.type === "DEDUCTION" && component.pph21Flag === true,
    ) ?? null;
  items.push({
    componentId: pph21Component?.id ?? null,
    componentCode: pph21Component?.code ?? "DEDUCTION_PPH21",
    type: "DEDUCTION",
    amount: pph21.amount,
    taxable: false,
    prorationFlag: false,
    trace: pph21.trace,
  });

  const deductionItems = items.filter((item) => item.type === "DEDUCTION");
  const deductions = roundHalfUp(
    sumDecimals(deductionItems.map((item) => item.amount)),
    2,
  );
  const net = roundHalfUp(gross.minus(deductions), 2);
  const employerItems = items.filter((item) => item.type === "EMPLOYER_COST");
  const employerCost = roundHalfUp(
    sumDecimals(employerItems.map((item) => item.amount)),
    2,
  );
  const totalEmployerCost = roundHalfUp(gross.plus(employerCost), 2);

  const traces = {
    gross: {
      formula: "sum(EARNING items)",
      inputs: { earningComponents: earnings.map((item) => item.componentCode) },
      result: decimalString(gross),
    },
    net: {
      formula: "gross - sum(DEDUCTION items)",
      inputs: {
        gross: gross.toFixed(2),
        deductions: decimalString(deductions),
        deductionComponents: deductionItems.map((item) => item.componentCode),
      },
      result: decimalString(net),
    },
    employerCost: {
      formula: "sum(EMPLOYER_COST items)",
      inputs: {
        employerComponents: employerItems.map((item) => item.componentCode),
      },
      result: decimalString(employerCost),
    },
    totalEmployerCost: {
      formula: "gross + employerCost",
      inputs: {
        gross: gross.toFixed(2),
        employerCost: decimalString(employerCost),
      },
      result: decimalString(totalEmployerCost),
    },
  } satisfies PayrollEmployeeResult["traces"];

  return {
    employeeId: input.employeeId,
    eligibility: input.eligibility ?? "ELIGIBLE",
    items,
    gross,
    deductions,
    net,
    employerCost,
    totalEmployerCost,
    traces,
  };
}

/** Pure run-level wrapper: per-employee results plus run totals. */
export function calculatePayrollRun(
  input: PayrollRunCalcInput,
): PayrollRunCalcResult {
  const employees = input.employees.map((employee) =>
    calculateEmployeePay(employee),
  );
  return {
    employees,
    totals: {
      employeeCount: employees.length,
      totalGross: roundHalfUp(
        sumDecimals(employees.map((employee) => employee.gross)),
        2,
      ),
      totalNet: roundHalfUp(
        sumDecimals(employees.map((employee) => employee.net)),
        2,
      ),
      totalEmployerCost: roundHalfUp(
        sumDecimals(employees.map((employee) => employee.totalEmployerCost)),
        2,
      ),
    },
  };
}
