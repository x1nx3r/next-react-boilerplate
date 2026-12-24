import type { Prisma } from "@/generated/prisma/client";
import { writeAudit } from "@/lib/audit/write";
import type { ActorContext } from "@/lib/identity/actor-core";
import { requirePermission } from "@/lib/identity/authorize";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError } from "@/lib/platform/errors";
import {
  assertCompanyAccess,
  assertPayrollWritable,
} from "@/lib/payroll/access";
import { isUniqueViolation } from "@/lib/payroll/errors";
import {
  runPayrollMutation,
  type PayrollMutationOptions,
} from "@/lib/payroll/mutation";
import {
  parsePayrollInput,
  updateSalaryComponentSchema,
  upsertSalaryComponentSchema,
  type SalaryComponentTypeValue,
  type UpdateSalaryComponentInput,
  type UpsertSalaryComponentInput,
} from "@/lib/payroll/schemas";

const TYPE_ORDER: Record<SalaryComponentTypeValue, number> = {
  EARNING: 0,
  DEDUCTION: 1,
  EMPLOYER_COST: 2,
};
const DEFAULT_LIMIT = 100;
const MAX_LIMIT = 200;

function encodeCursor(id: string): string {
  return Buffer.from(JSON.stringify({ id }), "utf8").toString("base64url");
}

function decodeCursor(cursor: string): string {
  const trimmed = cursor.trim();
  if (!trimmed) {
    throw domainError("VALIDATION_FAILED", { cursor: "invalid_cursor" });
  }
  try {
    const parsed = JSON.parse(
      Buffer.from(trimmed, "base64url").toString("utf8"),
    ) as { id?: unknown };
    if (typeof parsed.id === "string" && parsed.id.trim().length > 0) {
      return parsed.id.trim();
    }
  } catch {
    // Allow a raw component id when a caller passes one directly.
  }
  if (/^[A-Za-z0-9_-]{1,64}$/.test(trimmed)) return trimmed;
  throw domainError("VALIDATION_FAILED", { cursor: "invalid_cursor" });
}

function componentAuditPayload(component: {
  code: string;
  name: string;
  type: string;
  taxable: boolean;
  defaultAmount: Prisma.Decimal | null;
  bpjsCategory: string | null;
  pph21Flag: boolean;
  status: string;
}) {
  return {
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
    status: component.status,
  };
}

/**
 * Lists salary components for the tenant in deterministic order: EARNING,
 * DEDUCTION, EMPLOYER_COST, then code. SalaryComponent is tenant-scoped in
 * the schema; an optional companyId narrows the permission/audit scope.
 */
export async function listSalaryComponents(
  actor: ActorContext,
  filter: {
    type?: string;
    status?: string;
    companyId?: string | null;
    limit?: number;
    cursor?: string;
  } = {},
  tx?: Prisma.TransactionClient,
) {
  requirePermission(actor, "hris.payroll.component.read", {
    tenantId: actor.tenantId,
  });
  const db = tx ?? getPlatformPrisma();
  if (filter.companyId) {
    await assertCompanyAccess(db, actor, filter.companyId);
  }
  const allowedTypes = new Set(Object.keys(TYPE_ORDER));
  if (filter.type !== undefined && !allowedTypes.has(filter.type)) {
    throw domainError("VALIDATION_FAILED", {
      type: "validation.invalid_type",
    });
  }
  const where: Prisma.SalaryComponentWhereInput = {
    tenantId: actor.tenantId,
  };
  if (filter.type) {
    where.type = filter.type as Prisma.SalaryComponentWhereInput["type"];
  }
  if (filter.status) {
    if (filter.status !== "ACTIVE" && filter.status !== "ARCHIVED") {
      throw domainError("VALIDATION_FAILED", {
        status: "validation.invalid_status",
      });
    }
    where.status = filter.status;
  }
  const rows = await db.salaryComponent.findMany({ where });
  rows.sort((left, right) => {
    const typeDelta =
      TYPE_ORDER[left.type as SalaryComponentTypeValue] -
      TYPE_ORDER[right.type as SalaryComponentTypeValue];
    if (typeDelta !== 0) return typeDelta;
    const codeDelta = left.code.localeCompare(right.code);
    if (codeDelta !== 0) return codeDelta;
    return left.id.localeCompare(right.id);
  });
  const rawLimit = Number(filter.limit ?? DEFAULT_LIMIT);
  const limit = Number.isFinite(rawLimit)
    ? Math.min(Math.max(Math.trunc(rawLimit), 1), MAX_LIMIT)
    : DEFAULT_LIMIT;
  let startIndex = 0;
  if (filter.cursor) {
    const cursorId = decodeCursor(filter.cursor);
    const index = rows.findIndex((row) => row.id === cursorId);
    if (index < 0) {
      throw domainError("VALIDATION_FAILED", { cursor: "invalid_cursor" });
    }
    startIndex = index + 1;
  }
  const page = rows.slice(startIndex, startIndex + limit);
  const hasMore = startIndex + limit < rows.length;
  return {
    data: page,
    nextCursor:
      hasMore && page.length > 0
        ? encodeCursor(page[page.length - 1].id)
        : null,
  };
}

export async function getSalaryComponent(
  actor: ActorContext,
  componentId: string,
  tx?: Prisma.TransactionClient,
) {
  requirePermission(actor, "hris.payroll.component.read", {
    tenantId: actor.tenantId,
  });
  if (typeof componentId !== "string" || componentId.trim().length === 0) {
    throw domainError("VALIDATION_FAILED", {
      componentId: "must_not_be_empty",
    });
  }
  const db = tx ?? getPlatformPrisma();
  const component = await db.salaryComponent.findUnique({
    where: { id: componentId },
  });
  if (!component) throw domainError("NOT_FOUND");
  if (component.tenantId !== actor.tenantId) {
    throw domainError("TENANT_SCOPE_VIOLATION");
  }
  return component;
}

/**
 * Creates or updates a salary component keyed by tenant + code. Components are
 * never hard-deleted: setting status ARCHIVED archives them.
 */
export async function upsertSalaryComponent(
  actor: ActorContext,
  input: UpsertSalaryComponentInput,
  options?: Prisma.TransactionClient | PayrollMutationOptions,
) {
  requirePermission(actor, "hris.payroll.component.manage", {
    tenantId: actor.tenantId,
  });
  assertPayrollWritable(actor);
  const parsed = parsePayrollInput(upsertSalaryComponentSchema, input);
  const payload = { ...parsed };
  const execute = async (
    db: Prisma.TransactionClient,
  ): Promise<{
    status: number;
    body: { component: unknown; created: boolean };
  }> => {
    if (parsed.companyId) {
      await assertCompanyAccess(db, actor, parsed.companyId);
    }
    const existing = await db.salaryComponent.findUnique({
      where: {
        tenantId_code: { tenantId: actor.tenantId, code: parsed.code },
      },
    });
    if (existing) {
      const nextStatus = parsed.status ?? existing.status;
      const updated = await db.salaryComponent.update({
        where: { id: existing.id },
        data: {
          name: parsed.name,
          type: parsed.type,
          taxable: parsed.taxable ?? existing.taxable,
          defaultAmount:
            parsed.defaultAmount === undefined
              ? existing.defaultAmount === null
                ? null
                : existing.defaultAmount
              : parsed.defaultAmount,
          bpjsCategory:
            parsed.bpjsCategory === undefined
              ? existing.bpjsCategory
              : parsed.bpjsCategory,
          pph21Flag: parsed.pph21Flag ?? existing.pph21Flag,
          status: nextStatus,
        },
      });
      await writeAudit(db, {
        ctx: actor,
        companyId: parsed.companyId ?? null,
        action:
          nextStatus === "ARCHIVED" && existing.status !== "ARCHIVED"
            ? "SALARY_COMPONENT_ARCHIVED"
            : "SALARY_COMPONENT_UPDATED",
        entityType: "SalaryComponent",
        entityId: updated.id,
        before: componentAuditPayload(existing),
        after: componentAuditPayload(updated),
        sensitive: true,
      });
      return { status: 200, body: { component: updated, created: false } };
    }
    let created;
    try {
      created = await db.salaryComponent.create({
        data: {
          tenantId: actor.tenantId,
          code: parsed.code,
          name: parsed.name,
          type: parsed.type,
          taxable: parsed.taxable ?? true,
          defaultAmount: parsed.defaultAmount ?? null,
          bpjsCategory: parsed.bpjsCategory ?? null,
          pph21Flag: parsed.pph21Flag ?? false,
          status: parsed.status ?? "ACTIVE",
        },
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw domainError("CONFLICT_STATE", { code: "conflict" });
      }
      throw error;
    }
    await writeAudit(db, {
      ctx: actor,
      companyId: parsed.companyId ?? null,
      action: "SALARY_COMPONENT_CREATED",
      entityType: "SalaryComponent",
      entityId: created.id,
      after: componentAuditPayload(created),
      sensitive: true,
    });
    return { status: 201, body: { component: created, created: true } };
  };
  return runPayrollMutation(
    actor,
    "POST /api/v1/payroll/salary-components",
    payload,
    options,
    execute,
  );
}

export async function updateSalaryComponent(
  actor: ActorContext,
  componentId: string,
  input: UpdateSalaryComponentInput,
  options?: Prisma.TransactionClient | PayrollMutationOptions,
) {
  requirePermission(actor, "hris.payroll.component.manage", {
    tenantId: actor.tenantId,
  });
  assertPayrollWritable(actor);
  if (typeof componentId !== "string" || componentId.trim().length === 0) {
    throw domainError("VALIDATION_FAILED", {
      componentId: "must_not_be_empty",
    });
  }
  const parsed = parsePayrollInput(updateSalaryComponentSchema, input, "patch");
  const execute = async (
    db: Prisma.TransactionClient,
  ): Promise<{ status: number; body: { component: unknown } }> => {
    const existing = await db.salaryComponent.findUnique({
      where: { id: componentId },
    });
    if (!existing) throw domainError("NOT_FOUND");
    if (existing.tenantId !== actor.tenantId) {
      throw domainError("TENANT_SCOPE_VIOLATION");
    }
    if (parsed.companyId) {
      await assertCompanyAccess(db, actor, parsed.companyId);
    }
    const updated = await db.salaryComponent.update({
      where: { id: existing.id },
      data: {
        ...(parsed.name !== undefined ? { name: parsed.name } : {}),
        ...(parsed.type !== undefined ? { type: parsed.type } : {}),
        ...(parsed.taxable !== undefined ? { taxable: parsed.taxable } : {}),
        ...(parsed.defaultAmount !== undefined
          ? { defaultAmount: parsed.defaultAmount }
          : {}),
        ...(parsed.bpjsCategory !== undefined
          ? { bpjsCategory: parsed.bpjsCategory }
          : {}),
        ...(parsed.pph21Flag !== undefined
          ? { pph21Flag: parsed.pph21Flag }
          : {}),
        ...(parsed.status !== undefined ? { status: parsed.status } : {}),
      },
    });
    await writeAudit(db, {
      ctx: actor,
      companyId: parsed.companyId ?? null,
      action:
        parsed.status === "ARCHIVED" && existing.status !== "ARCHIVED"
          ? "SALARY_COMPONENT_ARCHIVED"
          : "SALARY_COMPONENT_UPDATED",
      entityType: "SalaryComponent",
      entityId: updated.id,
      before: componentAuditPayload(existing),
      after: componentAuditPayload(updated),
      sensitive: true,
    });
    return { status: 200, body: { component: updated } };
  };
  return runPayrollMutation(
    actor,
    `PATCH /api/v1/payroll/salary-components/${componentId}`,
    { componentId, patch: parsed },
    options,
    execute,
  );
}
