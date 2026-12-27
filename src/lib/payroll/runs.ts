import { Prisma } from "@/generated/prisma/client";
import type { PayrollRun, SalaryComponent } from "@/generated/prisma/client";
import { writeAudit } from "@/lib/audit/write";
import type { ActorContext } from "@/lib/identity/actor-core";
import { requirePermission } from "@/lib/identity/authorize";
import { getConfig } from "@/lib/platform/config";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError } from "@/lib/platform/errors";
import { toJsonValue } from "@/lib/platform/json";
import {
  assertCompanyAccess,
  assertPayrollWritable,
  canViewSalary,
  companyWideIds,
} from "@/lib/payroll/access";
import type { BpjsRates } from "@/lib/payroll/calc/bpjs";
import type {
  AllowanceSource,
  CompensationSegmentInput,
  PayrollComponentDefinition,
  PayrollEmployeeInput,
} from "@/lib/payroll/calc/engine";
import type { PtkpTable, TerBracket } from "@/lib/payroll/calc/pph21";
import {
  countCalendarDays,
  countWorkingDays,
  toUtcDate,
} from "@/lib/payroll/calc/proration";
import { decodeIdCursor, encodeIdCursor } from "@/lib/payroll/cursor";
import { payrollModuleError } from "@/lib/payroll/errors";
import {
  runPayrollMutation,
  type PayrollMutationOptions,
} from "@/lib/payroll/mutation";
import {
  createPopulationSnapshots,
  loadPopulation,
} from "@/lib/payroll/population";
import { loadPeriodForActor } from "@/lib/payroll/periods";
import { getPayrollProvider } from "@/lib/payroll/provider";
import { resolveEmploymentEndDate } from "@/lib/payroll/calc/population";
import {
  allowancesSchema,
  calculateRunSchema,
  createRunSchema,
  parsePayrollInput,
  periodBounds,
  type CreateRunInput,
} from "@/lib/payroll/schemas";

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;
const MS_PER_DAY = 24 * 60 * 60 * 1000;
const DEFAULT_WORKING_WEEK = [1, 2, 3, 4, 5] as const;

export async function loadRunForActor(
  db: Prisma.TransactionClient,
  actor: ActorContext,
  runId: string,
) {
  if (typeof runId !== "string" || runId.trim().length === 0) {
    throw domainError("VALIDATION_FAILED", { runId: "must_not_be_empty" });
  }
  const run = await db.payrollRun.findUnique({
    where: { id: runId },
    include: {
      period: {
        include: {
          company: {
            select: {
              id: true,
              tenantId: true,
              timezone: true,
              currency: true,
            },
          },
        },
      },
    },
  });
  if (!run) throw domainError("NOT_FOUND");
  if (run.tenantId !== actor.tenantId) {
    throw domainError("TENANT_SCOPE_VIOLATION");
  }
  if (!companyWideIds(actor).includes(run.companyId)) {
    throw domainError("FORBIDDEN_SCOPE");
  }
  return run;
}

function dayBefore(date: Date): Date {
  return new Date(date.getTime() - MS_PER_DAY);
}

function buildCompensationSegments(
  compensations: Array<{
    effectiveDate: Date;
    baseSalary: Prisma.Decimal;
    allowances: Prisma.JsonValue;
  }>,
  periodStart: Date,
  periodEnd: Date,
  cutOffDate: Date,
): CompensationSegmentInput[] | null {
  const relevant = compensations
    .filter((item) => item.effectiveDate.getTime() <= cutOffDate.getTime())
    .sort(
      (left, right) =>
        left.effectiveDate.getTime() - right.effectiveDate.getTime(),
    );
  if (relevant.length === 0) return null;
  const activeAtStart = [...relevant]
    .reverse()
    .find((item) => item.effectiveDate.getTime() <= periodStart.getTime());
  const toAllowances = (value: Prisma.JsonValue): AllowanceSource | null =>
    value === null ? null : (value as unknown as AllowanceSource);
  if (!activeAtStart) {
    const segments: CompensationSegmentInput[] = [];
    for (let index = 0; index < relevant.length; index += 1) {
      const current = relevant[index];
      if (!current) continue;
      const next = relevant[index + 1];
      const segmentStart =
        current.effectiveDate.getTime() > periodStart.getTime()
          ? current.effectiveDate
          : periodStart;
      const segmentEnd = next ? dayBefore(next.effectiveDate) : periodEnd;
      if (segmentEnd.getTime() < segmentStart.getTime()) continue;
      segments.push({
        effectiveFrom: segmentStart,
        effectiveTo: segmentEnd,
        baseSalary: current.baseSalary,
        allowances: toAllowances(current.allowances),
      });
    }
    return segments.length > 0 ? segments : null;
  }
  const changes = relevant.filter(
    (item) =>
      item.effectiveDate.getTime() > periodStart.getTime() &&
      item.effectiveDate.getTime() <= cutOffDate.getTime(),
  );
  const segments: CompensationSegmentInput[] = [];
  let current = activeAtStart;
  let cursor = periodStart;
  for (const change of changes) {
    const segmentEnd = dayBefore(change.effectiveDate);
    if (segmentEnd.getTime() >= cursor.getTime()) {
      segments.push({
        effectiveFrom: cursor,
        effectiveTo: segmentEnd,
        baseSalary: current.baseSalary,
        allowances: toAllowances(current.allowances),
      });
    }
    current = change;
    cursor = change.effectiveDate;
  }
  if (cursor.getTime() <= periodEnd.getTime()) {
    segments.push({
      effectiveFrom: cursor,
      effectiveTo: periodEnd,
      baseSalary: current.baseSalary,
      allowances: toAllowances(current.allowances),
    });
  }
  return segments;
}

function resolvePtkpStatus(person: {
  maritalStatus: string | null;
  dependents: Prisma.JsonValue;
}): string {
  const marital = (person.maritalStatus ?? "").trim().toUpperCase();
  const married =
    marital === "MARRIED" ||
    marital === "KAWIN" ||
    marital.startsWith("K/") ||
    marital.includes("MARRIED");
  let dependents = 0;
  if (Array.isArray(person.dependents)) {
    dependents = person.dependents.length;
  } else if (typeof person.dependents === "number") {
    dependents = person.dependents;
  } else if (
    person.dependents &&
    typeof person.dependents === "object" &&
    "count" in (person.dependents as Record<string, unknown>)
  ) {
    const count = (person.dependents as Record<string, unknown>).count;
    if (typeof count === "number") dependents = count;
  }
  const clamped = Math.min(Math.max(Math.trunc(dependents), 0), 3);
  return `${married ? "K" : "TK"}/${clamped}`;
}

async function loadUnpaidLeaveDays(
  db: Prisma.TransactionClient,
  input: {
    tenantId: string;
    employeeIds: readonly string[];
    periodStart: Date;
    periodEnd: Date;
    method: "WORKING_DAYS" | "CALENDAR_DAYS";
    workingWeek: readonly number[];
    holidays: readonly string[];
  },
): Promise<Map<string, Prisma.Decimal>> {
  const result = new Map<string, Prisma.Decimal>();
  if (input.employeeIds.length === 0) return result;
  const requests = await db.leaveRequest.findMany({
    where: {
      tenantId: input.tenantId,
      employeeId: { in: [...input.employeeIds] },
      status: "APPROVED",
      startDate: { lte: input.periodEnd },
      endDate: { gte: input.periodStart },
      leaveType: { OR: [{ paid: false }, { payrollImpact: true }] },
    },
    select: {
      employeeId: true,
      startDate: true,
      endDate: true,
      daysRequested: true,
    },
  });
  for (const request of requests) {
    const start = toUtcDate(request.startDate);
    const end = toUtcDate(request.endDate);
    const requested = request.daysRequested;
    let days = new Prisma.Decimal(0);
    if (
      start.getTime() >= input.periodStart.getTime() &&
      end.getTime() <= input.periodEnd.getTime()
    ) {
      days = requested;
    } else {
      const overlapStart =
        start.getTime() > input.periodStart.getTime()
          ? start
          : input.periodStart;
      const overlapEnd =
        end.getTime() < input.periodEnd.getTime() ? end : input.periodEnd;
      const overlapDays =
        overlapEnd.getTime() < overlapStart.getTime()
          ? 0
          : input.method === "CALENDAR_DAYS"
            ? countCalendarDays(overlapStart, overlapEnd)
            : countWorkingDays({
                start: overlapStart,
                end: overlapEnd,
                workingWeek: input.workingWeek,
                holidays: input.holidays,
              });
      days = new Prisma.Decimal(overlapDays).lessThan(requested)
        ? new Prisma.Decimal(overlapDays)
        : requested;
    }
    if (days.lessThanOrEqualTo(0)) continue;
    const current = result.get(request.employeeId) ?? new Prisma.Decimal(0);
    result.set(request.employeeId, current.plus(days));
  }
  return result;
}

function mapComponentDefinitions(
  components: readonly SalaryComponent[],
): PayrollComponentDefinition[] {
  return components.map((component) => ({
    id: component.id,
    code: component.code,
    name: component.name,
    type: component.type,
    taxable: component.taxable,
    defaultAmount:
      component.defaultAmount === null
        ? null
        : component.defaultAmount.toFixed(2),
    bpjsCategory: component.bpjsCategory,
    pph21Flag: component.pph21Flag,
  }));
}

function normalizeWorkingWeek(value: unknown): number[] {
  if (!Array.isArray(value)) return [...DEFAULT_WORKING_WEEK];
  const days = value
    .map((item) => Number(item))
    .filter((item) => Number.isInteger(item) && item >= 1 && item <= 7);
  return days.length > 0 ? days : [...DEFAULT_WORKING_WEEK];
}

function normalizeHolidays(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim().slice(0, 10))
    .filter((item) => item.length > 0);
}

export async function listRuns(
  actor: ActorContext,
  filter: {
    periodId?: string;
    companyId?: string | null;
    status?: string;
    limit?: number;
    cursor?: string;
  } = {},
  tx?: Prisma.TransactionClient,
) {
  requirePermission(actor, "hris.payroll.run.read", {
    tenantId: actor.tenantId,
  });
  const db = tx ?? getPlatformPrisma();
  let companyIds = companyWideIds(actor);
  if (filter.companyId) {
    const company = await assertCompanyAccess(
      db as Prisma.TransactionClient,
      actor,
      filter.companyId,
    );
    companyIds = [company.id];
  }
  const where: Prisma.PayrollRunWhereInput = {
    tenantId: actor.tenantId,
    companyId: { in: companyIds },
  };
  if (filter.periodId) {
    where.periodId = filter.periodId;
  }
  if (filter.status) {
    const statuses = [
      "DRAFT",
      "CALCULATING",
      "REVIEW",
      "VERIFIED",
      "APPROVED",
      "FINALIZED",
      "PAID",
    ];
    if (!statuses.includes(filter.status)) {
      throw domainError("VALIDATION_FAILED", {
        status: "validation.invalid_status",
      });
    }
    where.status = filter.status as Prisma.PayrollRunWhereInput["status"];
  }
  const rawLimit = Number(filter.limit ?? DEFAULT_LIMIT);
  const limit = Number.isFinite(rawLimit)
    ? Math.min(Math.max(Math.trunc(rawLimit), 1), MAX_LIMIT)
    : DEFAULT_LIMIT;
  const cursorId = filter.cursor ? decodeIdCursor(filter.cursor) : null;
  const rows = await db.payrollRun.findMany({
    where,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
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

export async function getRun(
  actor: ActorContext,
  runId: string,
  tx?: Prisma.TransactionClient,
) {
  requirePermission(actor, "hris.payroll.run.read", {
    tenantId: actor.tenantId,
  });
  const db = tx ?? getPlatformPrisma();
  const run = await loadRunForActor(
    db as Prisma.TransactionClient,
    actor,
    runId,
  );
  const [snapshots, items] = await Promise.all([
    db.populationSnapshot.findMany({
      where: { tenantId: actor.tenantId, runId: run.id },
      orderBy: { employeeId: "asc" },
    }),
    db.payrollItem.findMany({
      where: { tenantId: actor.tenantId, runId: run.id },
      orderBy: [{ employeeId: "asc" }, { createdAt: "asc" }, { id: "asc" }],
    }),
  ]);
  const { company: _company, ...period } = run.period;
  void _company;
  if (!canViewSalary(actor)) {
    return {
      ...run,
      period,
      snapshots,
      items: items.map((item) => ({
        ...item,
        amount: null,
        trace: null,
      })),
      maskedFields: ["items.amount", "items.trace"],
    };
  }
  return { ...run, period, snapshots, items };
}

/**
 * Creates a DRAFT payroll run from a period + scope. REGULAR requires a CLOSED
 * period; SPECIAL requires a reason and may restrict to employeeIds inside the
 * population. The run population snapshot is written once at creation and is
 * immutable; only one open (non-FINALIZED/PAID) run per period is allowed.
 */
export async function createRun(
  actor: ActorContext,
  input: CreateRunInput,
  options?: Prisma.TransactionClient | PayrollMutationOptions,
) {
  requirePermission(actor, "hris.payroll.run.execute", {
    tenantId: actor.tenantId,
  });
  assertPayrollWritable(actor);
  const parsed = parsePayrollInput(createRunSchema, input);
  const runType = parsed.runType ?? "REGULAR";
  const reason = parsed.reason?.trim() || null;
  if (runType === "SPECIAL" && !reason) {
    throw domainError("VALIDATION_FAILED", {
      reason: "required_for_special",
    });
  }
  if (runType === "REGULAR" && parsed.employeeIds !== undefined) {
    throw domainError("VALIDATION_FAILED", {
      employeeIds: "only_for_special",
    });
  }
  if (parsed.employeeIds !== undefined && parsed.employeeIds.length === 0) {
    throw domainError("VALIDATION_FAILED", {
      employeeIds: "must_not_be_empty",
    });
  }
  const execute = async (
    db: Prisma.TransactionClient,
  ): Promise<{
    status: number;
    body: {
      run: PayrollRun;
      population: Array<{ employeeId: string; eligibility: string }>;
    };
  }> => {
    if (parsed.companyId) {
      await assertCompanyAccess(db, actor, parsed.companyId);
    }
    const period = await loadPeriodForActor(db, actor, parsed.periodId);
    if (parsed.companyId && parsed.companyId !== period.companyId) {
      throw domainError("VALIDATION_FAILED", {
        companyId: "period_company_mismatch",
      });
    }
    if (runType === "REGULAR" && period.status !== "CLOSED") {
      throw domainError(
        "CONFLICT_STATE",
        { periodId: "period_not_closed" },
        "REGULAR runs require a CLOSED payroll period.",
      );
    }
    // Schema has no partial unique index for open runs; serialize concurrent
    // creation for the same tenant+period inside this transaction.
    await db.$queryRaw`SELECT 1::int AS locked FROM (SELECT pg_advisory_xact_lock(hashtextextended(${`payroll_run:${actor.tenantId}:${period.id}`}, 0))) AS lock`;
    const openRun = await db.payrollRun.findFirst({
      where: {
        tenantId: actor.tenantId,
        periodId: period.id,
        status: { notIn: ["FINALIZED", "PAID"] },
      },
      select: { id: true, status: true },
    });
    if (openRun) {
      throw domainError(
        "CONFLICT_STATE",
        { runs: "open_run_exists" },
        "An open payroll run already exists for this period.",
      );
    }
    const bounds = periodBounds(period.periodMonth);
    let population: Array<{
      employeeId: string;
      eligibility: "ELIGIBLE" | "EXCLUDED" | "JOINER" | "RESIGNER";
    }>;
    if (period.status === "CLOSED") {
      const periodSnapshots = await db.populationSnapshot.findMany({
        where: {
          tenantId: actor.tenantId,
          periodId: period.id,
          runId: null,
        },
        select: { employeeId: true, eligibility: true },
        orderBy: { employeeId: "asc" },
      });
      population = periodSnapshots.map((snapshot) => ({
        employeeId: snapshot.employeeId,
        eligibility: snapshot.eligibility,
      }));
    } else {
      population = await loadPopulation(db, {
        tenantId: actor.tenantId,
        companyId: period.companyId,
        periodStart: bounds.start,
        periodEnd: bounds.end,
        cutOffDate: period.cutOffDate,
      });
    }
    if (parsed.employeeIds !== undefined) {
      const byId = new Map(
        population.map((member) => [member.employeeId, member]),
      );
      const requested = [...new Set(parsed.employeeIds)];
      const missing = requested.filter((id) => !byId.has(id));
      if (missing.length > 0) {
        throw domainError("VALIDATION_FAILED", {
          employeeIds: "not_in_population",
        });
      }
      population = requested
        .map((id) => byId.get(id))
        .filter(
          (
            member,
          ): member is {
            employeeId: string;
            eligibility: "ELIGIBLE" | "EXCLUDED" | "JOINER" | "RESIGNER";
          } => Boolean(member),
        )
        .sort((left, right) => left.employeeId.localeCompare(right.employeeId));
    }
    const run = await db.payrollRun.create({
      data: {
        tenantId: actor.tenantId,
        companyId: period.companyId,
        periodId: period.id,
        runType,
        status: "DRAFT",
        version: 0,
        employeeCount: population.length,
        createdBy: actor.userId,
      },
    });
    const snapshotAt = new Date();
    await createPopulationSnapshots(db, {
      tenantId: actor.tenantId,
      periodId: period.id,
      runId: run.id,
      members: population,
      snapshotAt,
    });
    await writeAudit(db, {
      ctx: actor,
      companyId: period.companyId,
      action: "PAYROLL_RUN_CREATED",
      entityType: "PayrollRun",
      entityId: run.id,
      after: {
        companyId: period.companyId,
        periodId: period.id,
        runType,
        reason,
        status: run.status,
        employeeCount: population.length,
        snapshotAt: snapshotAt.toISOString(),
      },
      sensitive: true,
    });
    return {
      status: 201,
      body: { run, population },
    };
  };
  return runPayrollMutation(
    actor,
    "POST /api/v1/payroll/runs",
    {
      periodId: parsed.periodId,
      runType,
      reason,
      employeeIds: parsed.employeeIds ?? null,
      companyId: parsed.companyId ?? null,
    },
    options,
    execute,
  );
}

/**
 * Calculates a DRAFT run synchronously in one transaction (documented async
 * seam: populations > 300 can move behind a job without changing the engine).
 * Writes a CALCULATING -> REVIEW transition, one PayrollItem per component per
 * employee with trace JSON (inputs/formula/result), and run totals.
 * Missing compensation/employment inputs -> 422 INPUT_DATA_MISSING.
 */
export async function calculateRun(
  actor: ActorContext,
  runId: string,
  options?: Prisma.TransactionClient | PayrollMutationOptions,
) {
  requirePermission(actor, "hris.payroll.run.execute", {
    tenantId: actor.tenantId,
  });
  assertPayrollWritable(actor);
  const parsed = parsePayrollInput(calculateRunSchema, {});
  void parsed;
  const execute = async (
    db: Prisma.TransactionClient,
  ): Promise<{
    status: number;
    body: {
      run: PayrollRun;
      totals: {
        employeeCount: number;
        totalGross: Prisma.Decimal;
        totalNet: Prisma.Decimal;
        totalEmployerCost: Prisma.Decimal;
      };
      itemCount: number;
    };
  }> => {
    const run = await loadRunForActor(db, actor, runId);
    if (run.status !== "DRAFT") {
      throw domainError(
        "CONFLICT_STATE",
        { runId: "run_not_draft" },
        "Only a DRAFT payroll run can be calculated.",
      );
    }
    const period = run.period;
    const bounds = periodBounds(period.periodMonth);
    const snapshots = await db.populationSnapshot.findMany({
      where: { tenantId: actor.tenantId, runId: run.id },
      select: { employeeId: true, eligibility: true },
      orderBy: { employeeId: "asc" },
    });
    const employeeIds = snapshots.map((snapshot) => snapshot.employeeId);
    const employees = await db.employee.findMany({
      where: { tenantId: actor.tenantId, id: { in: employeeIds } },
      select: {
        id: true,
        person: { select: { maritalStatus: true, dependents: true } },
        employment: {
          select: {
            startDate: true,
            endDate: true,
            status: true,
            statusEffectiveAt: true,
          },
        },
        compensations: {
          where: { effectiveDate: { lte: period.cutOffDate } },
          orderBy: { effectiveDate: "asc" },
          select: { effectiveDate: true, baseSalary: true, allowances: true },
        },
      },
    });
    const employeeById = new Map(
      employees.map((employee) => [employee.id, employee]),
    );
    const missingFields: Record<string, string> = {};
    for (const employeeId of employeeIds) {
      const employee = employeeById.get(employeeId);
      if (!employee) {
        missingFields[employeeId] = "employee_missing";
        continue;
      }
      if (!employee.employment) {
        missingFields[employeeId] = "employment_missing";
        continue;
      }
      if (employee.compensations.length === 0) {
        missingFields[employeeId] = "compensation_missing";
      }
    }
    if (Object.keys(missingFields).length > 0) {
      throw payrollModuleError(
        "INPUT_DATA_MISSING",
        422,
        missingFields,
        "Missing compensation or employment inputs for one or more employees.",
      );
    }
    const invalidAllowances: Record<string, string> = {};
    for (const employee of employees) {
      for (const compensation of employee.compensations) {
        if (compensation.allowances === null) continue;
        if (!allowancesSchema.safeParse(compensation.allowances).success) {
          invalidAllowances[`${employee.id}.allowances`] =
            "validation.invalid_allowances";
          break;
        }
      }
    }
    if (Object.keys(invalidAllowances).length > 0) {
      throw domainError(
        "VALIDATION_FAILED",
        invalidAllowances,
        "Invalid compensation allowances for one or more employees.",
      );
    }

    const prorationMethodRaw = await getConfig<string>(
      actor.tenantId,
      run.companyId,
      "PAYROLL",
      "proration_method",
      db,
    );
    const prorationMethod =
      prorationMethodRaw === "CALENDAR_DAYS" ? "CALENDAR_DAYS" : "WORKING_DAYS";
    const taxMethodRaw = await getConfig<string>(
      actor.tenantId,
      run.companyId,
      "PAYROLL",
      "tax_method",
      db,
    );
    const taxMethod =
      taxMethodRaw === "ANNUALIZED" ? "ANNUALIZED" : "TER_MONTHLY";
    const workingWeek = normalizeWorkingWeek(
      await getConfig<unknown>(
        actor.tenantId,
        run.companyId,
        "EMPLOYMENT",
        "working_week",
        db,
      ),
    );
    const holidays = normalizeHolidays(
      await getConfig<unknown>(
        actor.tenantId,
        run.companyId,
        "ATTENDANCE",
        "holidays",
        db,
      ),
    );
    const bpjsRatesRaw = await getConfig<unknown>(
      actor.tenantId,
      run.companyId,
      "PAYROLL",
      "bpjs_rates",
      db,
    );
    const bpjsRates =
      bpjsRatesRaw &&
      typeof bpjsRatesRaw === "object" &&
      !Array.isArray(bpjsRatesRaw)
        ? (bpjsRatesRaw as BpjsRates)
        : null;
    const terTableRaw = await getConfig<unknown>(
      actor.tenantId,
      run.companyId,
      "PAYROLL",
      "ter_table",
      db,
    );
    const terTable = Array.isArray(terTableRaw)
      ? (terTableRaw as TerBracket[])
      : null;
    const ptkpTableRaw = await getConfig<unknown>(
      actor.tenantId,
      run.companyId,
      "PAYROLL",
      "ptkp_table",
      db,
    );
    const ptkpTable =
      ptkpTableRaw &&
      typeof ptkpTableRaw === "object" &&
      !Array.isArray(ptkpTableRaw)
        ? (ptkpTableRaw as PtkpTable)
        : null;
    const components = await db.salaryComponent.findMany({
      where: { tenantId: actor.tenantId, status: "ACTIVE" },
      orderBy: { code: "asc" },
    });
    const componentDefinitions = mapComponentDefinitions(components);
    const unpaidLeaveDays = await loadUnpaidLeaveDays(db, {
      tenantId: actor.tenantId,
      employeeIds,
      periodStart: bounds.start,
      periodEnd: bounds.end,
      method: prorationMethod,
      workingWeek,
      holidays,
    });

    const calcInputs: PayrollEmployeeInput[] = [];
    for (const snapshot of snapshots) {
      const employee = employeeById.get(snapshot.employeeId);
      if (!employee?.employment) continue;
      const segments = buildCompensationSegments(
        employee.compensations,
        bounds.start,
        bounds.end,
        period.cutOffDate,
      );
      if (!segments) {
        throw payrollModuleError(
          "INPUT_DATA_MISSING",
          422,
          { [snapshot.employeeId]: "compensation_missing" },
          "Missing compensation or employment inputs for one or more employees.",
        );
      }
      calcInputs.push({
        employeeId: employee.id,
        eligibility: snapshot.eligibility,
        employmentStartDate: employee.employment.startDate,
        employmentEndDate: resolveEmploymentEndDate({
          endDate: employee.employment.endDate,
          status: employee.employment.status,
          statusEffectiveAt: employee.employment.statusEffectiveAt,
        }),
        segments,
        unpaidLeaveDays: unpaidLeaveDays.get(employee.id)?.toFixed(2) ?? "0",
        ptkpStatus: resolvePtkpStatus(employee.person),
        components: componentDefinitions,
        periodStart: bounds.start,
        periodEnd: bounds.end,
        prorationMethod,
        taxMethod,
        workingWeek,
        holidays,
        bpjsRates,
        terTable,
        ptkpTable,
      });
    }

    const provider = getPayrollProvider();
    const result = provider.calculateRun({ employees: calcInputs });
    const now = new Date();
    const started = await db.payrollRun.updateMany({
      where: { id: run.id, tenantId: actor.tenantId, status: "DRAFT" },
      data: {
        status: "CALCULATING",
        calculationStartedAt: now,
        version: { increment: 1 },
      },
    });
    if (started.count !== 1) {
      throw domainError("CONFLICT_STATE", { runId: "run_not_draft" });
    }
    await db.payrollItem.deleteMany({
      where: { tenantId: actor.tenantId, runId: run.id },
    });
    let itemCount = 0;
    for (const employeeResult of result.employees) {
      for (const item of employeeResult.items) {
        await db.payrollItem.create({
          data: {
            tenantId: actor.tenantId,
            runId: run.id,
            employeeId: employeeResult.employeeId,
            componentId: item.componentId,
            componentCode: item.componentCode,
            type: item.type,
            amount: item.amount,
            taxable: item.taxable,
            prorationFlag: item.prorationFlag,
            trace: toJsonValue(item.trace),
            status: "CALCULATED",
          },
        });
        itemCount += 1;
      }
    }
    const finished = await db.payrollRun.updateMany({
      where: { id: run.id, tenantId: actor.tenantId, status: "CALCULATING" },
      data: {
        status: "REVIEW",
        calculatedAt: now,
        employeeCount: result.totals.employeeCount,
        totalGross: result.totals.totalGross,
        totalNet: result.totals.totalNet,
        version: { increment: 1 },
      },
    });
    if (finished.count !== 1) {
      throw domainError("CONFLICT_STATE", { runId: "run_not_calculating" });
    }
    const updated = await db.payrollRun.findUniqueOrThrow({
      where: { id: run.id },
    });
    await writeAudit(db, {
      ctx: actor,
      companyId: run.companyId,
      action: "PAYROLL_RUN_CALCULATED",
      entityType: "PayrollRun",
      entityId: run.id,
      before: { status: "DRAFT" },
      after: {
        status: updated.status,
        employeeCount: result.totals.employeeCount,
        itemCount,
      },
      sensitive: true,
    });
    return {
      status: 200,
      body: {
        run: updated,
        totals: result.totals,
        itemCount,
      },
    };
  };
  return runPayrollMutation(
    actor,
    `POST /api/v1/payroll/runs/${runId}/calculate`,
    { runId },
    options,
    execute,
  );
}
