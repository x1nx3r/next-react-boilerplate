import type { Compensation, Prisma } from "@/generated/prisma/client";
import { writeAudit } from "@/lib/audit/write";
import type { ActorContext } from "@/lib/identity/actor-core";
import { requirePermission } from "@/lib/identity/authorize";
import { getPlatformPrisma } from "@/lib/platform/db";
import { TABLE_PAGE_SIZE_MAX } from "@/lib/table/pagination";
import { domainError } from "@/lib/platform/errors";
import { toJsonValue } from "@/lib/platform/json";
import {
  assertCompanyAccess,
  assertEmployeeAccess,
  assertPayrollWritable,
  canViewSalary,
  companyWideIds,
} from "@/lib/payroll/access";
import { decodeIdCursor, encodeIdCursor } from "@/lib/payroll/cursor";
import { isUniqueViolation, payrollModuleError } from "@/lib/payroll/errors";
import {
  runPayrollMutation,
  type PayrollMutationOptions,
} from "@/lib/payroll/mutation";
import {
  createCompensationSchema,
  parsePayrollInput,
  type CreateCompensationInput,
} from "@/lib/payroll/schemas";

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = TABLE_PAGE_SIZE_MAX;

type CompensationView =
  | Compensation
  | (Omit<Compensation, "baseSalary" | "allowances"> & {
      baseSalary: null;
      allowances: null;
      maskedFields: string[];
    });

function presentCompensation(
  compensation: Compensation,
  actor: ActorContext,
): CompensationView {
  if (canViewSalary(actor)) {
    return compensation;
  }
  return {
    ...compensation,
    baseSalary: null,
    allowances: null,
    maskedFields: ["baseSalary", "allowances"],
  };
}

/**
 * Lists effective-dated compensation rows in the actor's tenant/company
 * scope. Salary fields are masked unless the actor holds hris.salary.view.
 */
function parseCompensationDateBound(
  value: string,
  field: string,
  endOfDay: boolean,
): Date {
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const parsed = new Date(
      `${trimmed}T${endOfDay ? "23:59:59.999" : "00:00:00.000"}Z`,
    );
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    throw domainError("VALIDATION_FAILED", { [field]: "invalid_date" });
  }
  return parsed;
}

export type CompensationSortKey =
  "employee" | "company" | "effectiveDate" | "createdAt" | "baseSalary";

export async function listCompensations(
  actor: ActorContext,
  filter: {
    employeeId?: string;
    employeeIds?: string[];
    companyId?: string | null;
    companyIds?: string[];
    effectiveDateFrom?: string;
    effectiveDateTo?: string;
    createdAtFrom?: string;
    createdAtTo?: string;
    baseSalaryMin?: number;
    baseSalaryMax?: number;
    sort?: {
      key: CompensationSortKey;
      direction: "asc" | "desc";
    };
    limit?: number;
    cursor?: string;
  } = {},
  tx?: Prisma.TransactionClient,
) {
  requirePermission(actor, "hris.payroll.compensation.read", {
    tenantId: actor.tenantId,
  });
  if (!filter || typeof filter !== "object") {
    throw domainError("VALIDATION_FAILED", { filter: "must_be_an_object" });
  }
  const db = tx ?? getPlatformPrisma();
  const canSeeSalary = canViewSalary(actor);
  if (
    !canSeeSalary &&
    (filter.sort?.key === "baseSalary" ||
      filter.baseSalaryMin !== undefined ||
      filter.baseSalaryMax !== undefined)
  ) {
    throw domainError("FORBIDDEN_SCOPE", undefined, "Salary is masked.");
  }
  let scopedCompanyIds: string[] | null = null;
  if (filter.companyId) {
    const company = await assertCompanyAccess(db, actor, filter.companyId);
    scopedCompanyIds = [company.id];
  } else if (filter.companyIds && filter.companyIds.length > 0) {
    const ids: string[] = [];
    for (const companyId of [...new Set(filter.companyIds)]) {
      const company = await assertCompanyAccess(db, actor, companyId);
      ids.push(company.id);
    }
    scopedCompanyIds = ids;
  }
  const employeeIds = [
    ...new Set(
      [
        ...(filter.employeeId ? [filter.employeeId] : []),
        ...(filter.employeeIds ?? []),
      ].filter(Boolean),
    ),
  ];
  if (employeeIds.length > 0) {
    const enforceCompanyForEmployees = Boolean(
      filter.employeeId && (filter.companyId || filter.companyIds),
    );
    for (const employeeId of employeeIds) {
      const employee = await assertEmployeeAccess(db, actor, employeeId);
      if (
        enforceCompanyForEmployees &&
        scopedCompanyIds &&
        !scopedCompanyIds.includes(employee.companyId)
      ) {
        throw domainError("FORBIDDEN_SCOPE");
      }
    }
  }
  const rawLimit = Number(filter.limit ?? DEFAULT_LIMIT);
  const limit = Number.isFinite(rawLimit)
    ? Math.min(Math.max(Math.trunc(rawLimit), 1), MAX_LIMIT)
    : DEFAULT_LIMIT;
  const companyFilter = scopedCompanyIds
    ? scopedCompanyIds
    : employeeIds.length > 0
      ? undefined
      : companyWideIds(actor);
  const where: Prisma.CompensationWhereInput = {
    tenantId: actor.tenantId,
    ...(employeeIds.length === 1
      ? { employeeId: employeeIds[0] }
      : employeeIds.length > 1
        ? { employeeId: { in: employeeIds } }
        : {}),
    ...(companyFilter
      ? { employee: { companyId: { in: companyFilter } } }
      : {}),
  };
  if (filter.effectiveDateFrom || filter.effectiveDateTo) {
    where.effectiveDate = {
      ...(filter.effectiveDateFrom
        ? {
            gte: parseCompensationDateBound(
              filter.effectiveDateFrom,
              "effectiveDate",
              false,
            ),
          }
        : {}),
      ...(filter.effectiveDateTo
        ? {
            lte: parseCompensationDateBound(
              filter.effectiveDateTo,
              "effectiveDate",
              true,
            ),
          }
        : {}),
    };
  }
  if (filter.createdAtFrom || filter.createdAtTo) {
    where.createdAt = {
      ...(filter.createdAtFrom
        ? {
            gte: parseCompensationDateBound(
              filter.createdAtFrom,
              "createdAt",
              false,
            ),
          }
        : {}),
      ...(filter.createdAtTo
        ? {
            lte: parseCompensationDateBound(
              filter.createdAtTo,
              "createdAt",
              true,
            ),
          }
        : {}),
    };
  }
  if (
    filter.baseSalaryMin !== undefined ||
    filter.baseSalaryMax !== undefined
  ) {
    where.baseSalary = {
      ...(filter.baseSalaryMin !== undefined
        ? { gte: filter.baseSalaryMin }
        : {}),
      ...(filter.baseSalaryMax !== undefined
        ? { lte: filter.baseSalaryMax }
        : {}),
    };
  }
  const sortDirection = filter.sort?.direction === "asc" ? "asc" : "desc";
  let orderBy: Prisma.CompensationOrderByWithRelationInput[];
  switch (filter.sort?.key) {
    case "employee":
      orderBy = [
        { employee: { employeeCode: sortDirection } },
        { effectiveDate: "desc" },
        { id: sortDirection },
      ];
      break;
    case "company":
      orderBy = [
        { employee: { company: { name: sortDirection } } },
        { employee: { employeeCode: "asc" } },
        { id: sortDirection },
      ];
      break;
    case "effectiveDate":
      orderBy = [{ effectiveDate: sortDirection }, { id: sortDirection }];
      break;
    case "createdAt":
      orderBy = [{ createdAt: sortDirection }, { id: sortDirection }];
      break;
    case "baseSalary":
      orderBy = [{ baseSalary: sortDirection }, { id: sortDirection }];
      break;
    default:
      orderBy = [
        { employeeId: "asc" },
        { effectiveDate: "desc" },
        { id: "desc" },
      ];
  }
  const cursorId = filter.cursor ? decodeIdCursor(filter.cursor) : null;
  const rows = await db.compensation.findMany({
    where,
    orderBy,
    take: limit + 1,
    ...(cursorId ? { cursor: { id: cursorId }, skip: 1 } : {}),
  });
  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  return {
    data: page.map((row) => presentCompensation(row, actor)),
    nextCursor:
      hasMore && page.length > 0
        ? encodeIdCursor(page[page.length - 1].id)
        : null,
  };
}

/**
 * Adds one effective-dated compensation row. History is append-only: a row
 * for the same (employeeId, effectiveDate) is rejected with
 * COMPENSATION_EFFECTIVE_DATE_CONFLICT (409) and never overwritten.
 */
export async function createCompensation(
  actor: ActorContext,
  input: CreateCompensationInput,
  options?: Prisma.TransactionClient | PayrollMutationOptions,
) {
  requirePermission(actor, "hris.payroll.compensation.manage", {
    tenantId: actor.tenantId,
  });
  assertPayrollWritable(actor);
  const parsed = parsePayrollInput(createCompensationSchema, input);
  const execute = async (
    db: Prisma.TransactionClient,
  ): Promise<{
    status: number;
    body: { compensation: CompensationView };
  }> => {
    if (parsed.companyId) {
      await assertCompanyAccess(db, actor, parsed.companyId);
    }
    const employee = await assertEmployeeAccess(db, actor, parsed.employeeId);
    if (parsed.companyId && employee.companyId !== parsed.companyId) {
      throw domainError("VALIDATION_FAILED", {
        companyId: "employee_company_mismatch",
      });
    }
    const duplicate = await db.compensation.findUnique({
      where: {
        employeeId_effectiveDate: {
          employeeId: employee.id,
          effectiveDate: parsed.effectiveDate,
        },
      },
      select: { id: true },
    });
    if (duplicate) {
      throw payrollModuleError(
        "COMPENSATION_EFFECTIVE_DATE_CONFLICT",
        409,
        { effectiveDate: "conflict" },
        "Compensation already exists for this employee and effective date.",
      );
    }
    let created: Compensation;
    try {
      created = await db.compensation.create({
        data: {
          tenantId: actor.tenantId,
          employeeId: employee.id,
          effectiveDate: parsed.effectiveDate,
          baseSalary: parsed.baseSalary,
          allowances: toJsonValue(parsed.allowances ?? null),
          createdBy: actor.userId,
        },
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw payrollModuleError(
          "COMPENSATION_EFFECTIVE_DATE_CONFLICT",
          409,
          { effectiveDate: "conflict" },
          "Compensation already exists for this employee and effective date.",
        );
      }
      throw error;
    }
    await writeAudit(db, {
      ctx: actor,
      companyId: employee.companyId,
      action: "COMPENSATION_CREATED",
      entityType: "Compensation",
      entityId: created.id,
      after: {
        employeeId: created.employeeId,
        effectiveDate: created.effectiveDate.toISOString().slice(0, 10),
        baseSalary: created.baseSalary.toFixed(2),
        allowances: created.allowances,
      },
      sensitive: true,
    });
    return {
      status: 201,
      body: { compensation: presentCompensation(created, actor) },
    };
  };
  return runPayrollMutation(
    actor,
    "POST /api/v1/payroll/compensations",
    {
      employeeId: parsed.employeeId,
      effectiveDate: parsed.effectiveDate.toISOString(),
      baseSalary: parsed.baseSalary,
      allowances: parsed.allowances ?? null,
      companyId: parsed.companyId ?? null,
    },
    options,
    execute,
  );
}
