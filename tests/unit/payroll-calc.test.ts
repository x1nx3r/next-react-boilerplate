import { describe, expect, it } from "vitest";
import {
  bpjsCategoryRates,
  calculateBpjs,
  calculateBpjsShare,
  DEFAULT_BPJS_RATES,
} from "@/lib/payroll/calc/bpjs";
import {
  calculateEmployeePay,
  calculatePayrollRun,
  type PayrollComponentDefinition,
} from "@/lib/payroll/calc/engine";
import {
  decimalString,
  divideHalfUp,
  roundHalfUp,
  sumDecimals,
  toDecimal,
} from "@/lib/payroll/calc/money";
import {
  calculatePph21,
  DEFAULT_PTKP_TABLE,
  DEFAULT_TER_TABLE,
  resolvePtkpAmount,
  resolveTerBracket,
} from "@/lib/payroll/calc/pph21";
import {
  buildPopulationList,
  classifyPopulationEligibility,
} from "@/lib/payroll/calc/population";
import {
  calculateProration,
  countCalendarDays,
  countWorkingDays,
  dateKey,
} from "@/lib/payroll/calc/proration";
import { allowancesSchema } from "@/lib/payroll/schemas";

const PERIOD_START = "2026-01-01";
const PERIOD_END = "2026-01-31";
const JAN_2026_WORKING_DAYS = 22;

const COMPONENTS: PayrollComponentDefinition[] = [
  {
    id: "cmp-basic",
    code: "BASIC",
    name: "Basic Salary",
    type: "EARNING",
    taxable: true,
    defaultAmount: null,
    bpjsCategory: null,
    pph21Flag: false,
  },
  {
    id: "cmp-transport",
    code: "ALLOWANCE_TRANSPORT",
    name: "Transport Allowance",
    type: "EARNING",
    taxable: true,
    defaultAmount: "500000",
    bpjsCategory: null,
    pph21Flag: false,
  },
  {
    id: "cmp-pph",
    code: "DEDUCTION_PPH21",
    name: "PPh 21",
    type: "DEDUCTION",
    taxable: false,
    defaultAmount: null,
    bpjsCategory: null,
    pph21Flag: true,
  },
  {
    id: "cmp-bpjs-kes-e",
    code: "DEDUCTION_BPJS_KES",
    name: "BPJS Kesehatan (Employee)",
    type: "DEDUCTION",
    taxable: false,
    defaultAmount: null,
    bpjsCategory: "KESEHATAN",
    pph21Flag: false,
  },
  {
    id: "cmp-bpjs-jht-e",
    code: "DEDUCTION_BPJS_JHT",
    name: "BPJS JHT (Employee)",
    type: "DEDUCTION",
    taxable: false,
    defaultAmount: null,
    bpjsCategory: "JHT",
    pph21Flag: false,
  },
  {
    id: "cmp-bpjs-jp-e",
    code: "DEDUCTION_BPJS_JP",
    name: "BPJS JP (Employee)",
    type: "DEDUCTION",
    taxable: false,
    defaultAmount: null,
    bpjsCategory: "JP",
    pph21Flag: false,
  },
  {
    id: "cmp-bpjs-kes-r",
    code: "EMPLOYER_BPJS_KES",
    name: "BPJS Kesehatan (Employer)",
    type: "EMPLOYER_COST",
    taxable: false,
    defaultAmount: null,
    bpjsCategory: "KESEHATAN",
    pph21Flag: false,
  },
  {
    id: "cmp-bpjs-jht-r",
    code: "EMPLOYER_BPJS_JHT",
    name: "BPJS JHT (Employer)",
    type: "EMPLOYER_COST",
    taxable: false,
    defaultAmount: null,
    bpjsCategory: "JHT",
    pph21Flag: false,
  },
  {
    id: "cmp-bpjs-jp-r",
    code: "EMPLOYER_BPJS_JP",
    name: "BPJS JP (Employer)",
    type: "EMPLOYER_COST",
    taxable: false,
    defaultAmount: null,
    bpjsCategory: "JP",
    pph21Flag: false,
  },
];

function fullMonthInput(overrides: Record<string, unknown> = {}) {
  return {
    employeeId: "emp-1",
    eligibility: "ELIGIBLE" as const,
    employmentStartDate: "2024-01-01",
    employmentEndDate: null,
    baseSalary: "6000000",
    allowances: { transport: "500000" },
    components: COMPONENTS,
    periodStart: PERIOD_START,
    periodEnd: PERIOD_END,
    ...overrides,
  };
}

describe("payroll allowance input validation", () => {
  it("rejects non-amount values and prototype keys including own __proto__", () => {
    const ownProto = JSON.parse('{"__proto__":"not-a-number"}') as Record<
      string,
      unknown
    >;
    expect(allowancesSchema.safeParse(ownProto).success).toBe(false);
    expect(
      allowancesSchema.safeParse({ ["__proto__"]: "not-a-number" }).success,
    ).toBe(false);
    expect(
      allowancesSchema.safeParse({ constructor: "not-a-number" }).success,
    ).toBe(false);
    expect(
      allowancesSchema.safeParse({ prototype: "not-a-number" }).success,
    ).toBe(false);
    expect(
      allowancesSchema.safeParse({ transport: "not-a-number" }).success,
    ).toBe(false);
    expect(allowancesSchema.safeParse({ transport: -1 }).success).toBe(false);
    expect(allowancesSchema.safeParse({ transport: null }).success).toBe(false);
    expect(allowancesSchema.safeParse({ "": 100 }).success).toBe(false);
    expect(allowancesSchema.safeParse([{ amount: "abc" }]).success).toBe(false);
    const valid = allowancesSchema.safeParse({
      transport: 500000,
      meal: "250000",
    });
    expect(valid.success).toBe(true);
  });
});

describe("payroll money helpers", () => {
  it("rounds half-up to 2 decimals", () => {
    expect(decimalString(roundHalfUp(toDecimal("1.005")))).toBe("1.01");
    expect(decimalString(roundHalfUp(toDecimal("1.004")))).toBe("1.00");
    expect(decimalString(roundHalfUp(toDecimal("2.345")))).toBe("2.35");
    expect(decimalString(roundHalfUp(toDecimal("2.344")))).toBe("2.34");
  });

  it("divides half-up and rejects zero denominators", () => {
    expect(decimalString(divideHalfUp(toDecimal(1), toDecimal(3)))).toBe(
      "0.33",
    );
    expect(decimalString(divideHalfUp(toDecimal(2), toDecimal(3)))).toBe(
      "0.67",
    );
    expect(decimalString(divideHalfUp(toDecimal(1), toDecimal(8)))).toBe(
      "0.13",
    );
    expect(decimalString(divideHalfUp(toDecimal("100.05"), toDecimal(2)))).toBe(
      "50.03",
    );
    expect(() => divideHalfUp(toDecimal(1), toDecimal(0))).toThrow(RangeError);
  });

  it("sums decimals without floating point drift and rejects non-finite input", () => {
    expect(
      decimalString(
        sumDecimals([toDecimal("0.1"), toDecimal("0.2"), toDecimal("0.3")]),
      ),
    ).toBe("0.60");
    expect(() => toDecimal(Number.NaN)).toThrow(RangeError);
  });
});

describe("payroll proration", () => {
  it("counts working days and calendar days inclusively", () => {
    expect(countWorkingDays({ start: PERIOD_START, end: PERIOD_END })).toBe(
      JAN_2026_WORKING_DAYS,
    );
    expect(countCalendarDays(PERIOD_START, PERIOD_END)).toBe(31);
    expect(
      countWorkingDays({
        start: PERIOD_START,
        end: PERIOD_END,
        holidays: ["2026-01-01"],
      }),
    ).toBe(JAN_2026_WORKING_DAYS - 1);
    expect(countCalendarDays("2026-01-31", "2026-01-01")).toBe(0);
  });

  it("prorates a joiner mid-period", () => {
    const result = calculateProration({
      base: "4400000",
      startDate: "2026-01-19",
      endDate: null,
      periodStart: PERIOD_START,
      periodEnd: PERIOD_END,
    });
    expect(decimalString(result.amount)).toBe("2000000.00");
    expect(result.prorated).toBe(true);
    expect(result.trace.formula).toBe("base * workedDays / periodWorkingDays");
    expect(result.trace.inputs.workedDays).toBe("10.00");
    expect(result.trace.inputs.periodWorkingDays).toBe("22.00");
    expect(result.trace.result).toBe("2000000.00");
  });

  it("prorates a resigner mid-period", () => {
    const result = calculateProration({
      base: "4400000",
      startDate: "2024-01-01",
      endDate: "2026-01-15",
      periodStart: PERIOD_START,
      periodEnd: PERIOD_END,
    });
    expect(decimalString(result.amount)).toBe("2200000.00");
    expect(result.prorated).toBe(true);
    expect(result.trace.inputs.workedDays).toBe("11.00");
  });

  it("keeps a full-period employee at full base even with holidays configured", () => {
    const result = calculateProration({
      base: "4400000",
      startDate: "2024-01-01",
      endDate: null,
      periodStart: PERIOD_START,
      periodEnd: PERIOD_END,
      holidays: ["2026-01-01", "2026-01-02"],
    });
    expect(decimalString(result.amount)).toBe("4400000.00");
    expect(result.prorated).toBe(false);
    expect(result.trace.inputs.periodWorkingDays).toBe("20.00");
  });

  it("subtracts unpaid leave days from worked days", () => {
    const result = calculateProration({
      base: "4400000",
      startDate: "2024-01-01",
      endDate: null,
      periodStart: PERIOD_START,
      periodEnd: PERIOD_END,
      unpaidLeaveDays: 2,
    });
    expect(decimalString(result.amount)).toBe("4000000.00");
    expect(result.prorated).toBe(true);
    expect(result.trace.inputs.workedDays).toBe("20.00");
  });

  it("supports CALENDAR_DAYS proration with half-up rounding", () => {
    const result = calculateProration({
      base: "3100000",
      startDate: "2026-01-16",
      endDate: null,
      periodStart: PERIOD_START,
      periodEnd: PERIOD_END,
      method: "CALENDAR_DAYS",
    });
    expect(decimalString(result.amount)).toBe("1600000.00");
    expect(result.trace.inputs.periodWorkingDays).toBe("31.00");
    expect(result.trace.inputs.workedDays).toBe("16.00");

    const halfUp = calculateProration({
      base: "100.05",
      startDate: "2026-01-02",
      endDate: null,
      periodStart: "2026-01-01",
      periodEnd: "2026-01-02",
      method: "CALENDAR_DAYS",
    });
    expect(decimalString(halfUp.amount)).toBe("50.03");
  });

  it("returns zero for periods where the employee never worked", () => {
    const result = calculateProration({
      base: "4400000",
      startDate: "2026-02-01",
      endDate: null,
      periodStart: PERIOD_START,
      periodEnd: PERIOD_END,
    });
    expect(decimalString(result.amount)).toBe("0.00");
    expect(result.prorated).toBe(true);
  });

  it("formats date-only inputs as UTC keys", () => {
    expect(dateKey("2026-01-01")).toBe("2026-01-01");
    expect(dateKey(new Date("2026-01-01T23:00:00.000Z"))).toBe("2026-01-01");
  });
});

describe("payroll BPJS", () => {
  it("computes employee and employer shares for base below caps", () => {
    const result = calculateBpjs({ base: "6000000" });
    const byCategory = Object.fromEntries(
      result.items.map((item) => [item.category, item]),
    );
    expect(decimalString(byCategory.KESEHATAN.employee)).toBe("60000.00");
    expect(decimalString(byCategory.KESEHATAN.employer)).toBe("240000.00");
    expect(decimalString(byCategory.JHT.employee)).toBe("120000.00");
    expect(decimalString(byCategory.JHT.employer)).toBe("222000.00");
    expect(decimalString(byCategory.JP.employee)).toBe("60000.00");
    expect(decimalString(byCategory.JP.employer)).toBe("120000.00");
    expect(decimalString(result.employeeTotal)).toBe("240000.00");
    expect(decimalString(result.employerTotal)).toBe("582000.00");
  });

  it("caps Kesehatan at 12m and JP at 10m, JHT uncapped", () => {
    const result = calculateBpjs({ base: "20000000" });
    const byCategory = Object.fromEntries(
      result.items.map((item) => [item.category, item]),
    );
    expect(byCategory.KESEHATAN.employeeTrace.inputs.ceiling).toBe(
      "12000000.00",
    );
    expect(byCategory.KESEHATAN.employeeTrace.inputs.cappedBase).toBe(
      "12000000.00",
    );
    expect(decimalString(byCategory.KESEHATAN.employee)).toBe("120000.00");
    expect(decimalString(byCategory.KESEHATAN.employer)).toBe("480000.00");
    expect(byCategory.JP.employeeTrace.inputs.cappedBase).toBe("10000000.00");
    expect(decimalString(byCategory.JP.employee)).toBe("100000.00");
    expect(decimalString(byCategory.JP.employer)).toBe("200000.00");
    expect(byCategory.JHT.employeeTrace.inputs.ceiling).toBeNull();
    expect(decimalString(byCategory.JHT.employee)).toBe("400000.00");
    expect(decimalString(byCategory.JHT.employer)).toBe("740000.00");
  });

  it("rounds half-up and uses custom rates/caps", () => {
    const jht = calculateBpjsShare({
      base: "5555555",
      rate: 0.037,
      category: "JHT",
      share: "employer",
    });
    expect(decimalString(jht.amount)).toBe("205555.54");
    expect(jht.trace.formula).toBe("min(base, ceiling) * rate");
    expect(jht.trace.result).toBe("205555.54");

    const rounded = calculateBpjsShare({
      base: "1000.10",
      rate: 0.0005,
    });
    expect(decimalString(rounded.amount)).toBe("0.50");

    const result = calculateBpjs({
      base: "9000000",
      rates: {
        kesehatan: { employee: 0.02, employer: 0.05, cap: 5000000 },
        jht: { employee: 0, employer: 0 },
        jp: { employee: 0, employer: 0 },
      },
    });
    const kes = result.items.find((item) => item.category === "KESEHATAN");
    expect(kes?.employee.toString()).toBe("100000");
    expect(kes?.employer.toString()).toBe("250000");
  });

  it("exposes default rates used by the engine", () => {
    expect(bpjsCategoryRates(DEFAULT_BPJS_RATES, "KESEHATAN").cap).toBe(
      12000000,
    );
    expect(bpjsCategoryRates(null, "JP").employer).toBe(0.02);
  });
});

describe("payroll PPh 21", () => {
  it("resolves TER brackets including fallback boundaries", () => {
    expect(
      resolveTerBracket(
        toDecimal("6000000"),
        DEFAULT_TER_TABLE,
      )?.rate.toString(),
    ).toBe("0.02");
    expect(
      resolveTerBracket(
        toDecimal("5400000"),
        DEFAULT_TER_TABLE,
      )?.rate.toString(),
    ).toBe("0");
    expect(
      resolveTerBracket(
        toDecimal("5500000"),
        DEFAULT_TER_TABLE,
      )?.rate.toString(),
    ).toBe("0.0025");
    expect(
      resolveTerBracket(
        toDecimal("60000000"),
        DEFAULT_TER_TABLE,
      )?.rate.toString(),
    ).toBe("0.07");
    expect(resolveTerBracket(toDecimal("6000000"), [])).toBeNull();
  });

  it("computes TER_MONTHLY tax across brackets", () => {
    expect(
      calculatePph21({
        gross: "5400000",
        method: "TER_MONTHLY",
      }).amount.toString(),
    ).toBe("0");
    expect(
      calculatePph21({
        gross: "5500000",
        method: "TER_MONTHLY",
      }).amount.toString(),
    ).toBe("13750");
    expect(
      calculatePph21({
        gross: "6000000",
        method: "TER_MONTHLY",
      }).amount.toString(),
    ).toBe("120000");
    expect(
      calculatePph21({
        gross: "20000000",
        method: "TER_MONTHLY",
      }).amount.toString(),
    ).toBe("1000000");
    expect(
      calculatePph21({
        gross: "60000000",
        method: "TER_MONTHLY",
      }).amount.toString(),
    ).toBe("4200000");
    const trace = calculatePph21({
      gross: "6000000",
      method: "TER_MONTHLY",
    }).trace;
    expect(trace.formula).toBe("gross * rate");
    expect(trace.inputs.rate).toBe("0.02");
    expect(trace.result).toBe("120000.00");
  });

  it("rounds TER monthly tax half-up", () => {
    const result = calculatePph21({
      gross: "5555555",
      method: "TER_MONTHLY",
      terTable: [{ min: 0, max: null, rate: 0.01 }],
    });
    expect(result.amount.toFixed(2)).toBe("55555.55");
  });

  it("computes ANNUALIZED tax with PTKP and progressive brackets", () => {
    const typical = calculatePph21({
      gross: "10000000",
      method: "ANNUALIZED",
      ptkpStatus: "TK/0",
      ptkpTable: DEFAULT_PTKP_TABLE,
    });
    expect(typical.amount.toFixed(2)).toBe("325000.00");
    expect(typical.trace.inputs.annualTaxable).toBe("66000000.00");
    expect(typical.trace.inputs.annualTax).toBe("3900000.00");

    const zero = calculatePph21({
      gross: "4000000",
      method: "ANNUALIZED",
      ptkpStatus: "TK/0",
    });
    expect(zero.amount.toString()).toBe("0");
    expect(zero.trace.result).toBe("0.00");

    const high = calculatePph21({
      gross: "50000000",
      method: "ANNUALIZED",
      ptkpStatus: "TK/0",
    });
    expect(high.amount.toFixed(2)).toBe("8983333.33");
    expect(high.trace.inputs.annualTax).toBe("107800000.00");

    const married = calculatePph21({
      gross: "10000000",
      method: "ANNUALIZED",
      ptkpStatus: "K/1",
      ptkpTable: DEFAULT_PTKP_TABLE,
    });
    expect(married.trace.inputs.ptkp).toBe("63000000.00");
    expect(married.amount.toFixed(2)).toBe("237500.00");
  });

  it("resolves PTKP statuses and falls back to TK/0", () => {
    expect(resolvePtkpAmount("K/2", DEFAULT_PTKP_TABLE).amount.toString()).toBe(
      "67500000",
    );
    expect(
      resolvePtkpAmount("UNKNOWN", DEFAULT_PTKP_TABLE).amount.toString(),
    ).toBe("54000000");
    expect(resolvePtkpAmount(null).status).toBe("TK/0");
  });

  it("supports ANNUALIZED with rounding to 2 decimals", () => {
    const result = calculatePph21({
      gross: "1000001",
      method: "ANNUALIZED",
      ptkpStatus: "TK/0",
      ptkpTable: { "TK/0": 0 },
    });
    // annualGross 12000012 * 5% = 600000.60 / 12 = 50000.05
    expect(result.amount.toFixed(2)).toBe("50000.05");
  });
});

describe("payroll population classification", () => {
  const window = {
    periodStart: PERIOD_START,
    periodEnd: PERIOD_END,
    cutOffDate: PERIOD_END,
  };

  it("labels joiners, resigners, eligible and excluded", () => {
    expect(
      classifyPopulationEligibility(
        {
          employeeId: "e1",
          startDate: "2026-01-19",
          status: "ACTIVE",
        },
        window,
      ),
    ).toBe("JOINER");
    expect(
      classifyPopulationEligibility(
        {
          employeeId: "e2",
          startDate: "2024-01-01",
          status: "TERMINATED",
          statusEffectiveAt: "2026-01-15",
        },
        window,
      ),
    ).toBe("RESIGNER");
    expect(
      classifyPopulationEligibility(
        {
          employeeId: "e3",
          startDate: "2024-01-01",
          status: "ACTIVE",
        },
        window,
      ),
    ).toBe("ELIGIBLE");
    expect(
      classifyPopulationEligibility(
        {
          employeeId: "e4",
          startDate: "2024-01-01",
          status: "TERMINATED",
          statusEffectiveAt: "2025-12-31",
        },
        window,
      ),
    ).toBeNull();
    expect(
      classifyPopulationEligibility(
        {
          employeeId: "e5",
          startDate: "2026-02-05",
          status: "PROBATION",
        },
        window,
      ),
    ).toBeNull();
    expect(
      classifyPopulationEligibility(
        {
          employeeId: "e6",
          startDate: "2024-01-01",
          status: "PREBOARDING",
        },
        window,
      ),
    ).toBeNull();
    expect(
      classifyPopulationEligibility(
        {
          employeeId: "e7",
          startDate: "2024-01-01",
          status: "ARCHIVED",
        },
        window,
      ),
    ).toBeNull();
  });

  it("builds a deterministically sorted population", () => {
    const list = buildPopulationList(
      [
        {
          employeeId: "b",
          startDate: "2024-01-01",
          status: "ACTIVE",
        },
        {
          employeeId: "a",
          startDate: "2026-01-19",
          status: "ACTIVE",
        },
        {
          employeeId: "c",
          startDate: "2024-01-01",
          status: "ARCHIVED",
        },
      ],
      window,
    );
    expect(list).toEqual([
      { employeeId: "a", eligibility: "JOINER" },
      { employeeId: "b", eligibility: "ELIGIBLE" },
    ]);
  });
});

describe("payroll engine", () => {
  it("computes gross, BPJS, PPh 21 TER, net and employer cost with traces", () => {
    const result = calculateEmployeePay(fullMonthInput());
    const byCode = Object.fromEntries(
      result.items.map((item) => [item.componentCode, item]),
    );
    expect(byCode.BASIC.amount.toString()).toBe("6000000");
    expect(byCode.BASIC.prorationFlag).toBe(false);
    expect(byCode.ALLOWANCE_TRANSPORT.amount.toString()).toBe("500000");
    expect(byCode.ALLOWANCE_TRANSPORT.componentId).toBe("cmp-transport");
    expect(decimalString(result.gross)).toBe("6500000.00");
    expect(byCode.DEDUCTION_BPJS_KES.amount.toString()).toBe("60000");
    expect(byCode.DEDUCTION_BPJS_JHT.amount.toString()).toBe("120000");
    expect(byCode.DEDUCTION_BPJS_JP.amount.toString()).toBe("60000");
    expect(byCode.DEDUCTION_PPH21.amount.toString()).toBe("130000");
    expect(byCode.EMPLOYER_BPJS_KES.amount.toString()).toBe("240000");
    expect(byCode.EMPLOYER_BPJS_JHT.amount.toString()).toBe("222000");
    expect(byCode.EMPLOYER_BPJS_JP.amount.toString()).toBe("120000");
    expect(decimalString(result.deductions)).toBe("370000.00");
    expect(decimalString(result.net)).toBe("6130000.00");
    expect(decimalString(result.employerCost)).toBe("582000.00");
    expect(decimalString(result.totalEmployerCost)).toBe("7082000.00");
    expect(result.traces.gross.formula).toBe("sum(EARNING items)");
    expect(result.traces.net.result).toBe("6130000.00");
    expect(byCode.BASIC.trace.formula).toContain("workedDays");
    expect(byCode.BASIC.trace.result).toBe("6000000.00");
    expect(byCode.EMPLOYER_BPJS_KES.type).toBe("EMPLOYER_COST");
    expect(
      result.items
        .filter((item) => item.type === "EMPLOYER_COST")
        .every((item) => item.amount.greaterThan(0)),
    ).toBe(true);
  });

  it("prorates base and allowances for a mid-month joiner", () => {
    const result = calculateEmployeePay(
      fullMonthInput({
        employmentStartDate: "2026-01-19",
        baseSalary: "4400000",
        allowances: { transport: "500000" },
      }),
    );
    const byCode = Object.fromEntries(
      result.items.map((item) => [item.componentCode, item]),
    );
    expect(byCode.BASIC.amount.toFixed(2)).toBe("2000000.00");
    expect(byCode.BASIC.prorationFlag).toBe(true);
    expect(byCode.ALLOWANCE_TRANSPORT.amount.toFixed(2)).toBe("227272.73");
    expect(byCode.ALLOWANCE_TRANSPORT.prorationFlag).toBe(true);
    expect(decimalString(result.gross)).toBe("2227272.73");
    expect(byCode.DEDUCTION_PPH21.amount.toString()).toBe("0");
    // BPJS base uses monthly base salary, not the prorated amount.
    expect(byCode.DEDUCTION_BPJS_KES.amount.toString()).toBe("44000");
    expect(byCode.DEDUCTION_BPJS_JHT.amount.toString()).toBe("88000");
    expect(byCode.DEDUCTION_BPJS_JP.amount.toString()).toBe("44000");
    expect(decimalString(result.net)).toBe("2051272.73");
    expect(byCode.EMPLOYER_BPJS_KES.prorationFlag).toBe(false);
  });

  it("prorates base and allowances for a mid-month resigner", () => {
    const result = calculateEmployeePay(
      fullMonthInput({
        employmentEndDate: "2026-01-15",
        baseSalary: "4400000",
        allowances: { transport: "500000" },
      }),
    );
    const byCode = Object.fromEntries(
      result.items.map((item) => [item.componentCode, item]),
    );
    expect(byCode.BASIC.amount.toFixed(2)).toBe("2200000.00");
    expect(byCode.BASIC.prorationFlag).toBe(true);
    expect(byCode.ALLOWANCE_TRANSPORT.amount.toFixed(2)).toBe("250000.00");
  });

  it("applies unpaid leave once through proration", () => {
    const result = calculateEmployeePay(
      fullMonthInput({
        baseSalary: "4400000",
        allowances: { transport: "500000" },
        unpaidLeaveDays: 2,
      }),
    );
    const byCode = Object.fromEntries(
      result.items.map((item) => [item.componentCode, item]),
    );
    expect(byCode.BASIC.amount.toFixed(2)).toBe("4000000.00");
    expect(byCode.ALLOWANCE_TRANSPORT.amount.toFixed(2)).toBe("454545.45");
    expect(decimalString(result.gross)).toBe("4454545.45");
    expect(byCode.BASIC.prorationFlag).toBe(true);
    expect(
      result.items.some((item) => item.componentCode.includes("UNPAID")),
    ).toBe(false);
  });

  it("explains single-segment base and allowance traces with the shared proration inputs", () => {
    const joiner = calculateEmployeePay(
      fullMonthInput({
        employmentStartDate: "2026-01-19",
        baseSalary: "4400000",
        allowances: { transport: "500000" },
      }),
    );
    const base = joiner.items.find((item) => item.componentCode === "BASIC");
    const baseInputs = base?.trace.inputs as Record<string, string>;
    expect(base?.trace.formula).toBe("base * workedDays / periodWorkingDays");
    expect(base?.amount.toFixed(2)).toBe(
      divideHalfUp(
        toDecimal(baseInputs.base ?? "0").mul(
          toDecimal(baseInputs.workedDays ?? "0"),
        ),
        toDecimal(baseInputs.periodWorkingDays ?? "1"),
      ).toFixed(2),
    );
    const allowance = joiner.items.find(
      (item) => item.componentCode === "ALLOWANCE_TRANSPORT",
    );
    const allowanceInputs = allowance?.trace.inputs as Record<string, string>;
    expect(allowance?.trace.formula).toBe(
      "allowance * workedDays / periodWorkingDays",
    );
    expect(allowance?.amount.toFixed(2)).toBe(
      divideHalfUp(
        toDecimal(allowanceInputs.allowance ?? "0").mul(
          toDecimal(allowanceInputs.workedDays ?? "0"),
        ),
        toDecimal(allowanceInputs.periodWorkingDays ?? "1"),
      ).toFixed(2),
    );

    const unpaid = calculateEmployeePay(
      fullMonthInput({ baseSalary: "4400000", unpaidLeaveDays: 2 }),
    );
    const unpaidRawWorked: Record<string, string> = {};
    for (const code of ["BASIC", "ALLOWANCE_TRANSPORT"]) {
      const item = unpaid.items.find((entry) => entry.componentCode === code);
      const inputs = item?.trace.inputs as Record<string, string>;
      const variable = code === "BASIC" ? "base" : "allowance";
      expect(item?.amount.toFixed(2)).toBe(
        divideHalfUp(
          toDecimal(inputs[variable] ?? "0").mul(
            toDecimal(inputs.workedDays ?? "0"),
          ),
          toDecimal(inputs.periodWorkingDays ?? "1"),
        ).toFixed(2),
      );
      expect(inputs.rawWorkedDays).toBe("22.00");
      expect(inputs.workedDays).toBe("20.00");
      expect(inputs.unpaidLeaveDays).toBe("2.00");
      expect(
        toDecimal(inputs.rawWorkedDays ?? "0")
          .minus(toDecimal(inputs.unpaidLeaveDays ?? "0"))
          .toFixed(2),
      ).toBe(toDecimal(inputs.workedDays ?? "0").toFixed(2));
      unpaidRawWorked[code] = inputs.rawWorkedDays ?? "";
    }
    expect(unpaidRawWorked.BASIC).toBe(unpaidRawWorked.ALLOWANCE_TRANSPORT);
  });

  it("drops invalid intervals and keeps raw - unpaid = worked when unpaid exceeds worked days", () => {
    const result = calculateEmployeePay(
      fullMonthInput({
        employmentStartDate: "2026-01-29",
        unpaidLeaveDays: 5,
        baseSalary: undefined,
        allowances: undefined,
        segments: [
          {
            effectiveFrom: "2026-01-01",
            effectiveTo: "2026-01-15",
            baseSalary: "4400000",
            allowances: {},
          },
          {
            effectiveFrom: "2026-01-29",
            effectiveTo: "2026-01-30",
            baseSalary: "4400000",
            allowances: {},
          },
          {
            effectiveFrom: "2026-01-31",
            effectiveTo: "2026-01-31",
            baseSalary: "4400000",
            allowances: {},
          },
        ],
      }),
    );
    const base = result.items.find((item) => item.componentCode === "BASIC");
    const inputs = base?.trace.inputs as Record<string, unknown>;
    expect(base?.amount.toString()).toBe("0");
    expect(inputs.rawWorkedDays).toBe("2.00");
    expect(inputs.unpaidLeaveDays).toBe("2.00");
    expect(inputs.workedDays).toBe("0.00");
    expect(
      toDecimal(String(inputs.rawWorkedDays))
        .minus(toDecimal(String(inputs.unpaidLeaveDays)))
        .toFixed(2),
    ).toBe(toDecimal(String(inputs.workedDays)).toFixed(2));
    const tracedSegments = inputs.segments as Array<Record<string, string>>;
    expect(tracedSegments).toHaveLength(2);
    for (const segment of tracedSegments) {
      expect(
        segment.effectiveFrom?.localeCompare(segment.effectiveTo ?? ""),
      ).toBeLessThanOrEqual(0);
      expect(
        toDecimal(segment.rawWorkedDays ?? "0")
          .minus(toDecimal(segment.unpaidLeaveDays ?? "0"))
          .toFixed(2),
      ).toBe(toDecimal(segment.workedDays ?? "0").toFixed(2));
    }
  });

  it("supports a mid-period compensation change using segments", () => {
    const result = calculateEmployeePay(
      fullMonthInput({
        segments: [
          {
            effectiveFrom: "2026-01-01",
            effectiveTo: "2026-01-15",
            baseSalary: "4400000",
            allowances: { transport: "500000" },
          },
          {
            effectiveFrom: "2026-01-16",
            effectiveTo: "2026-01-31",
            baseSalary: "6600000",
            allowances: { transport: "750000" },
          },
        ],
        baseSalary: undefined,
        allowances: undefined,
      }),
    );
    const byCode = Object.fromEntries(
      result.items.map((item) => [item.componentCode, item]),
    );
    expect(byCode.BASIC.amount.toFixed(2)).toBe("5500000.00");
    expect(byCode.ALLOWANCE_TRANSPORT.amount.toFixed(2)).toBe("625000.00");
    expect(byCode.BASIC.prorationFlag).toBe(true);
    expect(byCode.BASIC.trace.formula).toContain("sum(base_i * workedDays_i");
    expect(byCode.ALLOWANCE_TRANSPORT.trace.formula).toBe(
      "sum(allowance_i * workedDays_i / periodWorkingDays)",
    );
    for (const item of [byCode.BASIC, byCode.ALLOWANCE_TRANSPORT]) {
      const segments = (
        item.trace.inputs as {
          segments?: Array<{ amount?: string }>;
        }
      ).segments;
      expect(segments).toHaveLength(2);
      const sum = segments?.reduce(
        (total, segment) => total.plus(toDecimal(segment.amount ?? "0")),
        toDecimal(0),
      );
      expect(sum?.toFixed(2)).toBe(item.amount.toFixed(2));
    }
    const allowanceSegments =
      (
        byCode.ALLOWANCE_TRANSPORT.trace.inputs as {
          segments?: Array<{
            allowance: string;
            workedDays: string;
            periodWorkingDays: string;
            amount: string;
          }>;
        }
      ).segments ?? [];
    for (const segment of allowanceSegments) {
      expect(segment.amount).toBe(
        divideHalfUp(
          toDecimal(segment.allowance).mul(toDecimal(segment.workedDays)),
          toDecimal(segment.periodWorkingDays),
        ).toFixed(2),
      );
    }
  });

  it("uses annualized tax when configured", () => {
    const result = calculateEmployeePay(
      fullMonthInput({
        baseSalary: "10000000",
        allowances: {},
        taxMethod: "ANNUALIZED",
        ptkpStatus: "TK/0",
      }),
    );
    const pph = result.items.find(
      (item) => item.componentCode === "DEDUCTION_PPH21",
    );
    expect(pph?.trace.inputs.method).toBe("ANNUALIZED");
    expect(pph?.amount.toFixed(2)).toBe("325000.00");
    const bpjs = result.items.find(
      (item) => item.componentCode === "DEDUCTION_BPJS_KES",
    );
    expect(bpjs?.amount.toString()).toBe("100000");
  });

  it("supports bonus feed and other deductions", () => {
    const result = calculateEmployeePay(
      fullMonthInput({
        baseSalary: "6000000",
        allowances: {},
        bonus: { performance: "1000000" },
        otherDeductions: { loan: "250000" },
        components: [
          ...COMPONENTS,
          {
            id: "cmp-loan",
            code: "DEDUCTION_LOAN",
            name: "Loan",
            type: "DEDUCTION",
            taxable: false,
            defaultAmount: null,
            bpjsCategory: null,
            pph21Flag: false,
          },
        ],
      }),
    );
    const byCode = Object.fromEntries(
      result.items.map((item) => [item.componentCode, item]),
    );
    expect(byCode.BONUS_PERFORMANCE).toBeTruthy();
    expect(byCode.BONUS_PERFORMANCE.amount.toString()).toBe("1000000");
    expect(byCode.DEDUCTION_LOAN.amount.toString()).toBe("250000");
    expect(decimalString(result.gross)).toBe("7000000.00");
    expect(byCode.DEDUCTION_PPH21.amount.toString()).toBe("140000");
    expect(byCode.DEDUCTION_LOAN.componentId).toBe("cmp-loan");
  });

  it("computes run totals deterministically", () => {
    const result = calculatePayrollRun({
      employees: [
        fullMonthInput({ employeeId: "e1" }),
        fullMonthInput({
          employeeId: "e2",
          employmentStartDate: "2026-01-19",
          baseSalary: "4400000",
          allowances: { transport: "500000" },
        }),
      ],
    });
    expect(result.totals.employeeCount).toBe(2);
    expect(result.totals.totalGross.toFixed(2)).toBe("8727272.73");
    expect(result.totals.totalNet.toFixed(2)).toBe("8181272.73");
    expect(result.totals.totalEmployerCost.toFixed(2)).toBe("9736072.73");
    expect(result.employees.map((employee) => employee.employeeId)).toEqual([
      "e1",
      "e2",
    ]);
  });
});
