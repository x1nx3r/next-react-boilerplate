import type { Compensation, Prisma } from "@/generated/prisma/client";
import { writeAudit } from "@/lib/audit/write";
import type { ActorContext } from "@/lib/identity/actor-core";
import { requirePermission } from "@/lib/identity/authorize";
import { getPlatformPrisma } from "@/lib/platform/db";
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
const MAX_LIMIT = 100;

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
export async function listCompensations(
  actor: ActorContext,
  filter: {
    employeeId?: string;
    companyId?: string | null;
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
  let scopedCompanyId: string | null = null;
  if (filter.companyId) {
    const company = await assertCompanyAccess(db, actor, filter.companyId);
    scopedCompanyId = company.id;
  }
  if (filter.employeeId) {
    const employee = await assertEmployeeAccess(db, actor, filter.employeeId);
    if (scopedCompanyId && employee.companyId !== scopedCompanyId) {
      throw domainError("FORBIDDEN_SCOPE");
    }
  }
  const rawLimit = Number(filter.limit ?? DEFAULT_LIMIT);
  const limit = Number.isFinite(rawLimit)
    ? Math.min(Math.max(Math.trunc(rawLimit), 1), MAX_LIMIT)
    : DEFAULT_LIMIT;
  const companyFilter = scopedCompanyId
    ? [scopedCompanyId]
    : filter.employeeId
      ? undefined
      : companyWideIds(actor);
  const where: Prisma.CompensationWhereInput = {
    tenantId: actor.tenantId,
    ...(filter.employeeId ? { employeeId: filter.employeeId } : {}),
    ...(companyFilter
      ? { employee: { companyId: { in: companyFilter } } }
      : {}),
  };
  const cursorId = filter.cursor ? decodeIdCursor(filter.cursor) : null;
  const rows = await db.compensation.findMany({
    where,
    orderBy: [{ employeeId: "asc" }, { effectiveDate: "desc" }, { id: "desc" }],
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
