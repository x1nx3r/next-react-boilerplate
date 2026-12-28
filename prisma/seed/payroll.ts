import type { Prisma } from "../../src/generated/prisma/client";
import type { SeedContext } from "./context";
import type { EmployeeSeed, TenantOrgData } from "./org-people";
import {
  addDays,
  dateAtUtc,
  dayOnly,
  insertBatches,
  seedChance,
  seedInt,
  seedPick,
  sid,
  type TenantInfo,
} from "./helpers";
import { seedWorkflowForEntity } from "./workflows";

type ComponentSeed = {
  id: string;
  code: string;
  name: string;
  type: "EARNING" | "DEDUCTION" | "EMPLOYER_COST";
  defaultAmount: string | null;
  bpjsCategory: string | null;
  pph21Flag: boolean;
  status: string;
};

const COMPONENT_TEMPLATES: Array<{
  code: string;
  name: string;
  type: ComponentSeed["type"];
  taxable?: boolean;
  defaultAmount?: string | null;
  bpjsCategory?: string | null;
  pph21Flag?: boolean;
  status?: string;
}> = [
  { code: "BASIC", name: "Basic Salary", type: "EARNING", taxable: true },
  {
    code: "ALLOWANCE_TRANSPORT",
    name: "Transport Allowance",
    type: "EARNING",
    taxable: true,
    defaultAmount: "500000",
  },
  {
    code: "ALLOWANCE_MEAL",
    name: "Meal Allowance",
    type: "EARNING",
    taxable: true,
    defaultAmount: "300000",
  },
  {
    code: "ALLOWANCE_HOUSING",
    name: "Housing Allowance",
    type: "EARNING",
    taxable: true,
    defaultAmount: "1500000",
  },
  {
    code: "ALLOWANCE_POSITION",
    name: "Position Allowance",
    type: "EARNING",
    taxable: true,
    defaultAmount: "750000",
  },
  { code: "OVERTIME", name: "Overtime", type: "EARNING", taxable: true },
  { code: "BONUS", name: "Performance Bonus", type: "EARNING", taxable: true },
  {
    code: "THR",
    name: "Holiday Allowance (THR)",
    type: "EARNING",
    taxable: true,
  },
  {
    code: "DEDUCTION_PPH21",
    name: "PPh 21",
    type: "DEDUCTION",
    taxable: false,
    pph21Flag: true,
  },
  {
    code: "DEDUCTION_BPJS_KES",
    name: "BPJS Kesehatan (Employee)",
    type: "DEDUCTION",
    bpjsCategory: "KESEHATAN",
  },
  {
    code: "DEDUCTION_BPJS_JHT",
    name: "BPJS JHT (Employee)",
    type: "DEDUCTION",
    bpjsCategory: "JHT",
  },
  {
    code: "DEDUCTION_BPJS_JP",
    name: "BPJS JP (Employee)",
    type: "DEDUCTION",
    bpjsCategory: "JP",
  },
  {
    code: "DEDUCTION_LOAN",
    name: "Employee Loan Repayment",
    type: "DEDUCTION",
  },
  { code: "DEDUCTION_ABSENCE", name: "Absence Deduction", type: "DEDUCTION" },
  {
    code: "EMPLOYER_BPJS_KES",
    name: "BPJS Kesehatan (Employer)",
    type: "EMPLOYER_COST",
    bpjsCategory: "KESEHATAN",
  },
  {
    code: "EMPLOYER_BPJS_JHT",
    name: "BPJS JHT (Employer)",
    type: "EMPLOYER_COST",
    bpjsCategory: "JHT",
  },
  {
    code: "EMPLOYER_BPJS_JP",
    name: "BPJS JP (Employer)",
    type: "EMPLOYER_COST",
    bpjsCategory: "JP",
  },
  {
    code: "LEGACY_TAX_ALLOWANCE",
    name: "Legacy Tax Allowance",
    type: "EARNING",
    status: "ARCHIVED",
  },
];

export function seedBaseSalary(
  employee: Pick<EmployeeSeed, "id" | "positionTitle" | "employeeCode">,
): number {
  const title = employee.positionTitle ?? "";
  let base: number;
  if (/Director|Head|VP/.test(title))
    base = seedInt(`${employee.id}:salary`, 24000000, 36000000);
  else if (/Manager/.test(title))
    base = seedInt(`${employee.id}:salary`, 15000000, 24000000);
  else if (/Senior|Lead|Supervisor|Counsel|Specialist/.test(title))
    base = seedInt(`${employee.id}:salary`, 9000000, 16000000);
  else if (/Intern/.test(title))
    base = seedInt(`${employee.id}:salary`, 2500000, 4000000);
  else base = seedInt(`${employee.id}:salary`, 5500000, 12000000);
  return Math.round(base / 100000) * 100000;
}

function monthRange(
  anchor: Date,
  count: number,
): Array<{
  year: number;
  month: number;
  periodMonth: string;
  periodStart: Date;
  periodEnd: Date;
}> {
  const out: Array<{
    year: number;
    month: number;
    periodMonth: string;
    periodStart: Date;
    periodEnd: Date;
  }> = [];
  for (let offset = -count + 1; offset <= 0; offset += 1) {
    const d = new Date(
      Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth() + offset, 1),
    );
    const year = d.getUTCFullYear();
    const month = d.getUTCMonth() + 1;
    const periodEnd = new Date(Date.UTC(year, month, 0));
    out.push({
      year,
      month,
      periodMonth: `${year}-${String(month).padStart(2, "0")}`,
      periodStart: dateAtUtc(year, month, 1),
      periodEnd,
    });
  }
  return out;
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

async function seedSalaryComponents(
  ctx: SeedContext,
  tenant: TenantInfo,
): Promise<Map<string, ComponentSeed>> {
  const map = new Map<string, ComponentSeed>();
  const templates =
    tenant.code === "STC"
      ? COMPONENT_TEMPLATES
      : COMPONENT_TEMPLATES.filter((c) => c.code !== "LEGACY_TAX_ALLOWANCE");
  for (const template of templates) {
    const record = await ctx.prisma.salaryComponent.upsert({
      where: {
        tenantId_code: { tenantId: tenant.tenantId, code: template.code },
      },
      update: {
        name: template.name,
        type: template.type,
        taxable: template.taxable ?? true,
        defaultAmount: template.defaultAmount ?? null,
        bpjsCategory: template.bpjsCategory ?? null,
        pph21Flag: template.pph21Flag ?? false,
        status: template.status ?? "ACTIVE",
      },
      create: {
        id: sid(`seed:salary-component:${tenant.code}:${template.code}`),
        tenantId: tenant.tenantId,
        code: template.code,
        name: template.name,
        type: template.type,
        taxable: template.taxable ?? true,
        defaultAmount: template.defaultAmount ?? null,
        bpjsCategory: template.bpjsCategory ?? null,
        pph21Flag: template.pph21Flag ?? false,
        status: template.status ?? "ACTIVE",
      },
    });
    map.set(record.code, {
      id: record.id,
      code: record.code,
      name: record.name,
      type: record.type as ComponentSeed["type"],
      defaultAmount: record.defaultAmount?.toString() ?? null,
      bpjsCategory: record.bpjsCategory,
      pph21Flag: record.pph21Flag,
      status: record.status,
    });
  }
  return map;
}

async function seedCompensations(
  ctx: SeedContext,
  tenant: TenantInfo,
  org: TenantOrgData,
): Promise<void> {
  const anchor = dayOnly(ctx.anchor);
  const createdBy = org.hrdUserId ?? org.adminUserId ?? "seed-system";
  const rows: Prisma.CompensationCreateManyInput[] = [];
  for (const employee of org.employees) {
    const base = seedBaseSalary(employee);
    const start = dayOnly(employee.startDate);
    const baseDate =
      tenant.code === "STC" && employee.isDemo ? dateAtUtc(2024, 1, 1) : start;
    rows.push({
      id: sid(`seed:comp:${tenant.code}:${employee.id}:base`),
      tenantId: tenant.tenantId,
      employeeId: employee.id,
      effectiveDate: baseDate,
      baseSalary: String(base),
      allowances: {
        transport: 500000,
        meal: 300000,
        housing: /Manager|Director|Head/.test(employee.positionTitle ?? "")
          ? 1500000
          : 0,
      },
      sourceEventId: null,
      createdBy,
    });
    if (seedChance(`comp:${tenant.code}:${employee.id}:raise`, 0.55)) {
      const raiseYear = anchor.getUTCFullYear();
      const raiseDate = dateAtUtc(raiseYear, 1, 1);
      if (
        raiseDate.getTime() > baseDate.getTime() &&
        raiseDate.getTime() <= anchor.getTime()
      ) {
        rows.push({
          id: sid(`seed:comp:${tenant.code}:${employee.id}:raise`),
          tenantId: tenant.tenantId,
          employeeId: employee.id,
          effectiveDate: raiseDate,
          baseSalary: String(Math.round((base * 1.08) / 100000) * 100000),
          allowances: {
            transport: 550000,
            meal: 330000,
            housing: /Manager|Director|Head/.test(employee.positionTitle ?? "")
              ? 1650000
              : 0,
          },
          sourceEventId: null,
          createdBy,
        });
      }
    }
  }
  await insertBatches(rows, (batch) =>
    ctx.prisma.compensation.createMany({ data: batch, skipDuplicates: true }),
  );
}

function compAsOf(
  comps: Array<{
    effectiveDate: Date;
    baseSalary: Prisma.Decimal;
    allowances: Prisma.JsonValue;
  }>,
  date: Date,
): { base: number; allowances: Record<string, number> } {
  const eligible = comps
    .filter((row) => row.effectiveDate.getTime() <= date.getTime())
    .sort((a, b) => a.effectiveDate.getTime() - b.effectiveDate.getTime());
  const chosen = eligible[eligible.length - 1] ?? comps[0];
  if (!chosen) return { base: 0, allowances: {} };
  const allowances =
    chosen.allowances &&
    typeof chosen.allowances === "object" &&
    !Array.isArray(chosen.allowances)
      ? (chosen.allowances as Record<string, number>)
      : {};
  return { base: Number(chosen.baseSalary), allowances };
}

function computePayrollLine(base: number, allowances: Record<string, number>) {
  const transport = Number(allowances.transport ?? 0);
  const meal = Number(allowances.meal ?? 0);
  const housing = Number(allowances.housing ?? 0);
  const gross = roundMoney(base + transport + meal + housing);
  const taxableBase = gross;
  const pph21 = roundMoney(taxableBase * 0.05);
  const bpjsKes = roundMoney(Math.min(base, 12000000) * 0.01);
  const bpjsJht = roundMoney(base * 0.02);
  const bpjsJp = roundMoney(Math.min(base, 10000000) * 0.01);
  const deductions = roundMoney(pph21 + bpjsKes + bpjsJht + bpjsJp);
  const net = roundMoney(gross - deductions);
  return {
    base,
    transport,
    meal,
    housing,
    gross,
    deductions,
    net,
    items: [
      { code: "BASIC", amount: base, type: "EARNING" as const, taxable: true },
      {
        code: "ALLOWANCE_TRANSPORT",
        amount: transport,
        type: "EARNING" as const,
        taxable: true,
      },
      {
        code: "ALLOWANCE_MEAL",
        amount: meal,
        type: "EARNING" as const,
        taxable: true,
      },
      ...(housing > 0
        ? [
            {
              code: "ALLOWANCE_HOUSING",
              amount: housing,
              type: "EARNING" as const,
              taxable: true,
            },
          ]
        : []),
      {
        code: "DEDUCTION_PPH21",
        amount: pph21,
        type: "DEDUCTION" as const,
        taxable: false,
      },
      {
        code: "DEDUCTION_BPJS_KES",
        amount: bpjsKes,
        type: "DEDUCTION" as const,
        taxable: false,
      },
      {
        code: "DEDUCTION_BPJS_JHT",
        amount: bpjsJht,
        type: "DEDUCTION" as const,
        taxable: false,
      },
      {
        code: "DEDUCTION_BPJS_JP",
        amount: bpjsJp,
        type: "DEDUCTION" as const,
        taxable: false,
      },
    ],
    pph21,
    bpjsKes,
    bpjsJht,
    bpjsJp,
  };
}

export async function seedPayrollExt(
  ctx: SeedContext,
  org: Record<"STC" | "TCN" | "TCL", TenantOrgData>,
): Promise<void> {
  if (ctx.profile === "minimal") return;
  for (const tenant of Object.values(ctx.tenants)) {
    const tenantOrg = org[tenant.code];
    const components = await seedSalaryComponents(ctx, tenant);
    await seedCompensations(ctx, tenant, tenantOrg);
    const anchor = dayOnly(ctx.anchor);
    const months = monthRange(anchor, tenant.code === "STC" ? 10 : 6);
    const periods: Array<{
      id: string;
      month: string;
      periodStart: Date;
      periodEnd: Date;
      closed: boolean;
    }> = [];
    for (const month of months) {
      const isCurrent =
        month.periodMonth ===
        `${anchor.getUTCFullYear()}-${String(anchor.getUTCMonth() + 1).padStart(2, "0")}`;
      const id = sid(`seed:payroll-period:${tenant.code}:${month.periodMonth}`);
      const record = await ctx.prisma.payrollPeriod.upsert({
        where: {
          companyId_periodMonth: {
            companyId: tenant.companyId,
            periodMonth: month.periodMonth,
          },
        },
        update: {
          cutOffDate: month.periodEnd,
          status: isCurrent ? "OPEN" : "CLOSED",
          closedAt: isCurrent ? null : addDays(month.periodEnd, 2),
        },
        create: {
          id,
          tenantId: tenant.tenantId,
          companyId: tenant.companyId,
          periodMonth: month.periodMonth,
          cutOffDate: month.periodEnd,
          timezone: "Asia/Jakarta",
          status: isCurrent ? "OPEN" : "CLOSED",
          closedAt: isCurrent ? null : addDays(month.periodEnd, 2),
        },
      });
      periods.push({
        id: record.id,
        month: month.periodMonth,
        periodStart: month.periodStart,
        periodEnd: month.periodEnd,
        closed: !isCurrent,
      });
    }

    const employees = tenantOrg.employees.filter(
      (e) => e.status !== "PREBOARDING",
    );
    const employeeIds = employees.map((e) => e.id);
    const compensations = await ctx.prisma.compensation.findMany({
      where: { tenantId: tenant.tenantId, employeeId: { in: employeeIds } },
      select: {
        employeeId: true,
        effectiveDate: true,
        baseSalary: true,
        allowances: true,
      },
      orderBy: { effectiveDate: "asc" },
    });
    const compsByEmployee = new Map<string, typeof compensations>();
    for (const comp of compensations) {
      const list = compsByEmployee.get(comp.employeeId) ?? [];
      list.push(comp);
      compsByEmployee.set(comp.employeeId, list);
    }
    const createdBy =
      tenantOrg.hrdUserId ??
      tenantOrg.adminUserId ??
      employees[0]?.userId ??
      "seed-system";
    const payrollUser =
      tenantOrg.employees.find((e) => /Payroll/.test(e.positionTitle ?? ""))
        ?.userId ?? createdBy;
    const financeUser =
      tenantOrg.employees.find((e) => /Finance/.test(e.positionTitle ?? ""))
        ?.userId ?? createdBy;

    const runRows: Prisma.PayrollRunCreateManyInput[] = [];
    const payslipRows: Prisma.PayslipCreateManyInput[] = [];
    const itemRows: Prisma.PayrollItemCreateManyInput[] = [];
    const snapshotRows: Prisma.PopulationSnapshotCreateManyInput[] = [];
    const attemptRows: Prisma.PaymentAttemptCreateManyInput[] = [];
    const runMeta: Array<{
      id: string;
      status: string;
      totalNet: number;
      period: (typeof periods)[number];
    }> = [];

    const paidRuns = Math.min(
      ctx.config.payrollPaidRuns,
      tenant.code === "STC" ? 4 : 2,
    );
    const closedPeriods = periods.filter((p) => p.closed);
    const runPeriods = closedPeriods.slice(-Math.max(paidRuns + 1, 2));
    // Paid and finalized runs on closed periods.
    for (let mi = 0; mi < runPeriods.length; mi += 1) {
      const period = runPeriods[mi]!;
      const status = mi === runPeriods.length - 1 ? "FINALIZED" : "PAID";
      const runId = sid(
        `seed:payroll-run:${tenant.code}:${period.month}:${status}`,
      );
      const eligibleEmployees = employees.filter(
        (e) =>
          dayOnly(e.startDate).getTime() <= period.periodEnd.getTime() &&
          !(
            e.status === "TERMINATED" &&
            e.statusEffectiveAt.getTime() < period.periodStart.getTime()
          ),
      );
      let totalGross = 0;
      let totalNet = 0;
      const localPayslips: Prisma.PayslipCreateManyInput[] = [];
      const localItems: Prisma.PayrollItemCreateManyInput[] = [];
      const localSnapshots: Prisma.PopulationSnapshotCreateManyInput[] = [];
      for (let ei = 0; ei < eligibleEmployees.length; ei += 1) {
        const employee = eligibleEmployees[ei]!;
        const comps = compsByEmployee.get(employee.id) ?? [];
        const { base, allowances } = compAsOf(comps, period.periodEnd);
        const line = computePayrollLine(base, allowances);
        totalGross += line.gross;
        totalNet += line.net;
        const payslipId = sid(
          `seed:payslip:${tenant.code}:${period.month}:${employee.id}`,
        );
        localPayslips.push({
          id: payslipId,
          tenantId: tenant.tenantId,
          runId,
          employeeId: employee.id,
          payslipNumber: `${tenant.code}-${period.month}-${String(ei + 1).padStart(5, "0")}`,
          gross: String(line.gross),
          deductions: {
            pph21: line.pph21,
            bpjsKesehatan: line.bpjsKes,
            bpjsJht: line.bpjsJht,
            bpjsJp: line.bpjsJp,
            total: line.deductions,
          },
          net: String(line.net),
          status: status === "PAID" ? "PAID" : "ISSUED",
          documentId: null,
          issuedAt: addDays(period.periodEnd, 1),
          paidAt: status === "PAID" ? addDays(period.periodEnd, 3) : null,
          createdAt: addDays(period.periodEnd, 1),
          updatedAt:
            status === "PAID"
              ? addDays(period.periodEnd, 3)
              : addDays(period.periodEnd, 1),
        });
        for (const item of line.items) {
          if (item.amount <= 0) continue;
          const component = components.get(item.code);
          localItems.push({
            id: sid(
              `seed:payroll-item:${tenant.code}:${period.month}:${employee.id}:${item.code}`,
            ),
            tenantId: tenant.tenantId,
            runId,
            employeeId: employee.id,
            componentId: component?.id ?? null,
            componentCode: item.code,
            type: item.type,
            amount: String(item.amount),
            taxable: item.taxable,
            prorationFlag: false,
            trace: { seeded: true, period: period.month },
            status: "CALCULATED",
            createdAt: addDays(period.periodEnd, 1),
            updatedAt: addDays(period.periodEnd, 1),
          });
        }
        const eligibility =
          employee.startDate.getTime() > period.periodStart.getTime()
            ? "JOINER"
            : employee.status === "TERMINATED"
              ? "RESIGNER"
              : seedChance(
                    `pop:${tenant.code}:${period.month}:${employee.id}:excl`,
                    0.02,
                  )
                ? "EXCLUDED"
                : "ELIGIBLE";
        localSnapshots.push({
          id: sid(`seed:pop:${tenant.code}:${period.month}:${employee.id}`),
          tenantId: tenant.tenantId,
          periodId: period.id,
          runId,
          employeeId: employee.id,
          eligibility,
          snapshotAt: period.periodEnd,
          createdAt: period.periodEnd,
          updatedAt: period.periodEnd,
        });
      }
      totalGross = roundMoney(totalGross);
      totalNet = roundMoney(totalNet);
      const sequenceDates = {
        calc: addDays(period.periodEnd, 1),
        verify: addDays(period.periodEnd, 2),
        approve: addDays(period.periodEnd, 3),
        finance: addDays(period.periodEnd, 4),
        finalize: addDays(period.periodEnd, 5),
        paid: addDays(period.periodEnd, 6),
      };
      runRows.push({
        id: runId,
        tenantId: tenant.tenantId,
        companyId: tenant.companyId,
        periodId: period.id,
        runType: "REGULAR",
        status,
        version: status === "PAID" ? 6 : 5,
        employeeCount: eligibleEmployees.length,
        totalGross: String(totalGross),
        totalNet: String(totalNet),
        calculationStartedAt: sequenceDates.calc,
        calculatedAt: addDays(sequenceDates.calc, 1),
        verifiedAt: sequenceDates.verify,
        verifiedBy: payrollUser,
        approvedAt: sequenceDates.approve,
        approvedBy: financeUser,
        financeSignOffAt: sequenceDates.finance,
        financeSignOffBy: financeUser,
        finalizedAt: sequenceDates.finalize,
        finalizedBy: payrollUser,
        paidAt: status === "PAID" ? sequenceDates.paid : null,
        createdBy,
        createdAt: period.periodEnd,
        updatedAt:
          status === "PAID" ? sequenceDates.paid : sequenceDates.finalize,
      });
      payslipRows.push(...localPayslips);
      itemRows.push(...localItems);
      snapshotRows.push(...localSnapshots);
      if (status === "PAID") {
        attemptRows.push({
          id: sid(`seed:payment:${tenant.code}:${period.month}:success`),
          tenantId: tenant.tenantId,
          runId,
          amount: String(totalNet),
          reference: `BANK-${tenant.code}-${period.month}-001`,
          status: "SUCCEEDED",
          createdBy: financeUser,
          createdAt: sequenceDates.paid,
          updatedAt: sequenceDates.paid,
        });
      } else {
        attemptRows.push({
          id: sid(`seed:payment:${tenant.code}:${period.month}:failed`),
          tenantId: tenant.tenantId,
          runId,
          amount: String(totalNet),
          reference: `BANK-${tenant.code}-${period.month}-FAIL`,
          status: "FAILED",
          createdBy: financeUser,
          createdAt: sequenceDates.paid,
          updatedAt: sequenceDates.paid,
        });
        attemptRows.push({
          id: sid(`seed:payment:${tenant.code}:${period.month}:returned`),
          tenantId: tenant.tenantId,
          runId,
          amount: String(totalNet),
          reference: `BANK-${tenant.code}-${period.month}-RET`,
          status: "RETURNED",
          createdBy: financeUser,
          createdAt: addDays(sequenceDates.paid, 1),
          updatedAt: addDays(sequenceDates.paid, 1),
        });
      }
      runMeta.push({ id: runId, status, totalNet, period });
    }

    // Current-period runs in all working statuses.
    const currentPeriod =
      periods.find((p) => !p.closed) ?? periods[periods.length - 1]!;
    const statuses =
      tenant.code === "STC"
        ? (["DRAFT", "CALCULATING", "REVIEW", "VERIFIED", "APPROVED"] as const)
        : (["DRAFT", "REVIEW"] as const);
    for (let si = 0; si < statuses.length; si += 1) {
      const status = statuses[si]!;
      const runId = sid(
        `seed:payroll-run:${tenant.code}:${currentPeriod.month}:${status}`,
      );
      const isDraft = status === "DRAFT";
      const count = isDraft ? 0 : employees.length;
      const sample = employees.slice(0, Math.min(10, employees.length));
      const totalGross = sample.reduce((sum, employee) => {
        const { base, allowances } = compAsOf(
          compsByEmployee.get(employee.id) ?? [],
          currentPeriod.periodEnd,
        );
        return sum + computePayrollLine(base, allowances).gross;
      }, 0);
      const totalNet = sample.reduce((sum, employee) => {
        const { base, allowances } = compAsOf(
          compsByEmployee.get(employee.id) ?? [],
          currentPeriod.periodEnd,
        );
        return sum + computePayrollLine(base, allowances).net;
      }, 0);
      runRows.push({
        id: runId,
        tenantId: tenant.tenantId,
        companyId: tenant.companyId,
        periodId: currentPeriod.id,
        runType: "REGULAR",
        status,
        version: si + 1,
        employeeCount: count,
        totalGross: count > 0 ? String(roundMoney(totalGross)) : null,
        totalNet: count > 0 ? String(roundMoney(totalNet)) : null,
        calculationStartedAt:
          status === "CALCULATING" ? addDays(anchor, -1) : null,
        calculatedAt: ["REVIEW", "VERIFIED", "APPROVED"].includes(status)
          ? addDays(anchor, -1)
          : null,
        verifiedAt: ["VERIFIED", "APPROVED"].includes(status) ? anchor : null,
        verifiedBy: ["VERIFIED", "APPROVED"].includes(status)
          ? payrollUser
          : null,
        approvedAt: status === "APPROVED" ? anchor : null,
        approvedBy: status === "APPROVED" ? financeUser : null,
        createdBy,
        createdAt: addDays(anchor, -5),
        updatedAt: anchor,
      });
      runMeta.push({
        id: runId,
        status,
        totalNet: roundMoney(totalNet),
        period: currentPeriod,
      });
    }
    await insertBatches(runRows, (batch) =>
      ctx.prisma.payrollRun.createMany({ data: batch, skipDuplicates: true }),
    );
    for (const run of runRows) {
      if (!run.id) continue;
      await ctx.prisma.payrollRun.update({
        where: { id: run.id },
        data: {
          runType: run.runType,
          status: run.status,
          version: run.version,
          employeeCount: run.employeeCount,
          totalGross: run.totalGross,
          totalNet: run.totalNet,
          calculationStartedAt: run.calculationStartedAt,
          calculatedAt: run.calculatedAt,
          verifiedAt: run.verifiedAt,
          verifiedBy: run.verifiedBy,
          approvedAt: run.approvedAt,
          approvedBy: run.approvedBy,
          financeSignOffAt: run.financeSignOffAt,
          financeSignOffBy: run.financeSignOffBy,
          finalizedAt: run.finalizedAt,
          finalizedBy: run.finalizedBy,
          paidAt: run.paidAt,
          updatedAt: run.updatedAt,
        },
      });
    }
    const seededRunIds = runRows
      .map((row) => row.id)
      .filter((id): id is string => typeof id === "string" && id.length > 0);
    const keepIds = (rows: ReadonlyArray<{ id?: string | null }>) =>
      rows
        .map((row) => row.id)
        .filter((id): id is string => typeof id === "string" && id.length > 0);
    if (seededRunIds.length > 0) {
      // Anchor-date reruns can change which employees are eligible for a run.
      // Remove stale seeded child rows so counts stay consistent.
      const keepPayslips = keepIds(payslipRows);
      const keepItems = keepIds(itemRows);
      const keepSnapshots = keepIds(snapshotRows);
      await ctx.prisma.payslip.deleteMany({
        where: {
          tenantId: tenant.tenantId,
          runId: { in: seededRunIds },
          ...(keepPayslips.length > 0 ? { id: { notIn: keepPayslips } } : {}),
        },
      });
      await ctx.prisma.payrollItem.deleteMany({
        where: {
          tenantId: tenant.tenantId,
          runId: { in: seededRunIds },
          ...(keepItems.length > 0 ? { id: { notIn: keepItems } } : {}),
        },
      });
      await ctx.prisma.populationSnapshot.deleteMany({
        where: {
          tenantId: tenant.tenantId,
          runId: { in: seededRunIds },
          ...(keepSnapshots.length > 0 ? { id: { notIn: keepSnapshots } } : {}),
        },
      });
    }
    await insertBatches(payslipRows, (batch) =>
      ctx.prisma.payslip.createMany({ data: batch, skipDuplicates: true }),
    );
    await insertBatches(itemRows, (batch) =>
      ctx.prisma.payrollItem.createMany({ data: batch, skipDuplicates: true }),
    );
    await insertBatches(snapshotRows, (batch) =>
      ctx.prisma.populationSnapshot.createMany({
        data: batch,
        skipDuplicates: true,
      }),
    );
    await insertBatches(attemptRows, (batch) =>
      ctx.prisma.paymentAttempt.createMany({
        data: batch,
        skipDuplicates: true,
      }),
    );

    // Payroll adjustments across statuses with workflows.
    const finalizedRuns = runMeta.filter(
      (run) => run.status === "FINALIZED" || run.status === "PAID",
    );
    const adjustmentCount =
      tenant.code === "STC" ? 18 : tenant.code === "TCN" ? 5 : 3;
    const adjustmentStatuses = [
      "PENDING_APPROVAL",
      "APPROVED",
      "REJECTED",
      "APPLIED",
    ] as const;
    const adjustmentRows: Prisma.PayrollAdjustmentCreateManyInput[] = [];
    for (let i = 0; i < adjustmentCount && finalizedRuns.length > 0; i += 1) {
      const run = finalizedRuns[i % finalizedRuns.length]!;
      const employee = employees[(i * 9 + 4) % employees.length]!;
      if (!employee.userId) continue;
      const id = sid(`seed:payroll-adjustment:${tenant.code}:${i}`);
      const status =
        adjustmentStatuses[(i * 3 + 1) % adjustmentStatuses.length]!;
      const workflowStatus =
        status === "PENDING_APPROVAL"
          ? "IN_REVIEW"
          : status === "REJECTED"
            ? "REJECTED"
            : "APPROVED";
      const workflowInstanceId =
        status === "APPLIED"
          ? null
          : await seedWorkflowForEntity(ctx, {
              tenant,
              type: "PAYROLL_ADJUSTMENT",
              entityType: "PayrollAdjustment",
              entityId: id,
              status: workflowStatus,
              requestedBy: employee.userId,
              approverUserId: financeUser,
              companyId: tenant.companyId,
              startedAt: addDays(run.period.periodEnd, 2 + i),
              comment: "Seeded payroll adjustment",
            });
      adjustmentRows.push({
        id,
        tenantId: tenant.tenantId,
        runId: run.id,
        employeeId: employee.id,
        adjustmentType: i % 2 === 0 ? "EARNING" : "DEDUCTION",
        amount: String(
          seedInt(`payroll-adj:${tenant.code}:${i}:amount`, 150000, 1500000),
        ),
        reason: seedPick(`payroll-adj:${tenant.code}:${i}:reason`, [
          "Overtime correction",
          "Missing transport reimbursement",
          "Late joining deduction",
          "One-off project bonus",
          "Medical claim adjustment",
        ]),
        documentId: null,
        status,
        workflowInstanceId,
        requestedBy: employee.userId,
        appliedAt:
          status === "APPLIED" ? addDays(run.period.periodEnd, 12) : null,
        createdAt: addDays(run.period.periodEnd, 2 + i),
        updatedAt:
          status === "APPLIED"
            ? addDays(run.period.periodEnd, 12)
            : addDays(run.period.periodEnd, 3 + i),
      });
    }
    if (adjustmentRows.length > 0) {
      await insertBatches(adjustmentRows, (batch) =>
        ctx.prisma.payrollAdjustment.createMany({
          data: batch,
          skipDuplicates: true,
        }),
      );
    }
    console.log(
      `[seed] ${tenant.code}: payroll seeded (${periods.length} periods, ${runRows.length} runs)`,
    );
  }
}
