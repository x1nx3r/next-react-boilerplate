import type { Prisma } from "@/generated/prisma/client";
import { writeAudit } from "@/lib/audit/write";
import type { ActorContext } from "@/lib/identity/actor-core";
import { requirePermission } from "@/lib/identity/authorize";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError } from "@/lib/platform/errors";
import {
  createCompanySchema,
  normalizeCompanyCode,
  normalizeCompanyCurrency,
  setCompanyStatusSchema,
  updateCompanySchema,
  type CreateCompanyInput,
  type SetCompanyStatusInput,
  type UpdateCompanyInput,
} from "./company-schemas";

type CompanyRecord = {
  id: string;
  tenantId: string;
  code: string;
  name: string;
  status: string;
  timezone: string;
  currency: string;
};

function requireCompanyActor(actor: ActorContext): void {
  if (
    !actor ||
    typeof actor.userId !== "string" ||
    actor.userId.length === 0 ||
    typeof actor.tenantId !== "string" ||
    actor.tenantId.length === 0
  ) {
    throw domainError("UNAUTHORIZED");
  }
}

function assertActorWritable(actor: ActorContext): void {
  if (actor.impersonation?.mode === "READ_ONLY") {
    throw domainError(
      "FORBIDDEN_SCOPE",
      undefined,
      "Read-only impersonation cannot modify companies.",
    );
  }
}

function serializeCompany(company: CompanyRecord) {
  return {
    id: company.id,
    code: company.code,
    name: company.name,
    status: company.status,
    timezone: company.timezone,
    currency: company.currency,
  };
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: string }).code === "P2002"
  );
}

function validationFields(
  issues: ReadonlyArray<{ path: PropertyKey[]; message: string }>,
) {
  const fields: Record<string, string> = {};
  for (const issue of issues) {
    const key = issue.path.length > 0 ? issue.path.join(".") : "input";
    if (!fields[key]) fields[key] = issue.message || "invalid_value";
  }
  return fields;
}

function parseCompanyInput<T>(
  schema: {
    safeParse: (input: unknown) =>
      | { success: true; data: T }
      | {
          success: false;
          error: {
            issues: ReadonlyArray<{ path: PropertyKey[]; message: string }>;
          };
        };
  },
  input: unknown,
): T {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw domainError(
      "VALIDATION_FAILED",
      validationFields(result.error.issues),
    );
  }
  return result.data;
}

async function withOptionalTransaction<T>(
  tx: Prisma.TransactionClient | undefined,
  run: (db: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  if (tx) return run(tx);
  return getPlatformPrisma().$transaction(run);
}

export async function listAdminCompanies(
  actor: ActorContext,
  tx?: Prisma.TransactionClient,
) {
  requireCompanyActor(actor);
  requirePermission(actor, "hris.config.manage", {
    tenantId: actor.tenantId,
  });
  return (tx ?? getPlatformPrisma()).company.findMany({
    where: { tenantId: actor.tenantId },
    select: {
      id: true,
      code: true,
      name: true,
      status: true,
      timezone: true,
      currency: true,
      createdAt: true,
      updatedAt: true,
      _count: {
        select: {
          employees: true,
          organizationUnits: true,
        },
      },
    },
    orderBy: { code: "asc" },
  });
}

export async function createCompany(
  actor: ActorContext,
  input: CreateCompanyInput,
  tx?: Prisma.TransactionClient,
) {
  requireCompanyActor(actor);
  assertActorWritable(actor);
  const data = parseCompanyInput(createCompanySchema, input);
  requirePermission(actor, "hris.config.manage", {
    tenantId: actor.tenantId,
  });
  const code = normalizeCompanyCode(data.code);
  const currency = normalizeCompanyCurrency(data.currency);
  const name = data.name.trim();
  const timezone = data.timezone.trim();
  return withOptionalTransaction(tx, async (db) => {
    const tenant = await db.tenant.findUnique({
      where: { id: actor.tenantId },
      select: { id: true, groupId: true, status: true },
    });
    if (!tenant) {
      throw domainError("NOT_FOUND", { tenant: "not_found" });
    }
    if (tenant.status !== "ACTIVE") {
      throw domainError("CONFLICT_STATE", { tenant: "inactive" });
    }
    const duplicate = await db.company.findFirst({
      where: {
        tenantId: actor.tenantId,
        code: { equals: code, mode: "insensitive" },
      },
      select: { id: true },
    });
    if (duplicate) {
      throw domainError("COMPANY_CODE_CONFLICT", { code: "already_exists" });
    }
    let created;
    try {
      created = await db.company.create({
        data: {
          tenantId: actor.tenantId,
          groupId: tenant.groupId,
          code,
          name,
          timezone,
          currency,
          status: "ACTIVE",
        },
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw domainError("COMPANY_CODE_CONFLICT", { code: "already_exists" });
      }
      throw error;
    }
    await writeAudit(db, {
      ctx: actor,
      tenantId: actor.tenantId,
      companyId: created.id,
      action: "COMPANY_CREATED",
      entityType: "Company",
      entityId: created.id,
      after: serializeCompany(created),
    });
    return created;
  });
}

export async function updateCompany(
  actor: ActorContext,
  input: UpdateCompanyInput,
  tx?: Prisma.TransactionClient,
) {
  requireCompanyActor(actor);
  assertActorWritable(actor);
  const data = parseCompanyInput(updateCompanySchema, input);
  const name = data.name.trim();
  const timezone = data.timezone.trim();
  const currency = normalizeCompanyCurrency(data.currency);
  return withOptionalTransaction(tx, async (db) => {
    const existing = await db.company.findUnique({
      where: { id: data.companyId },
    });
    if (!existing) {
      throw domainError("NOT_FOUND", { companyId: "not_found" });
    }
    if (existing.tenantId !== actor.tenantId) {
      throw domainError("TENANT_SCOPE_VIOLATION");
    }
    requirePermission(actor, "hris.config.manage", {
      tenantId: existing.tenantId,
      companyId: existing.id,
    });
    if (
      existing.name === name &&
      existing.timezone === timezone &&
      existing.currency === currency
    ) {
      return existing;
    }
    const updated = await db.company.update({
      where: { id: existing.id },
      data: { name, timezone, currency },
    });
    await writeAudit(db, {
      ctx: actor,
      tenantId: existing.tenantId,
      companyId: existing.id,
      action: "COMPANY_UPDATED",
      entityType: "Company",
      entityId: existing.id,
      before: serializeCompany(existing),
      after: serializeCompany(updated),
    });
    return updated;
  });
}

export async function setCompanyStatus(
  actor: ActorContext,
  input: SetCompanyStatusInput,
  tx?: Prisma.TransactionClient,
) {
  requireCompanyActor(actor);
  assertActorWritable(actor);
  const data = parseCompanyInput(setCompanyStatusSchema, input);
  return withOptionalTransaction(tx, async (db) => {
    const existing = await db.company.findUnique({
      where: { id: data.companyId },
    });
    if (!existing) {
      throw domainError("NOT_FOUND", { companyId: "not_found" });
    }
    if (existing.tenantId !== actor.tenantId) {
      throw domainError("TENANT_SCOPE_VIOLATION");
    }
    requirePermission(actor, "hris.config.manage", {
      tenantId: existing.tenantId,
      companyId: existing.id,
    });
    if (existing.status === data.status) return existing;
    if (data.status === "INACTIVE") {
      const activeCount = await db.company.count({
        where: { tenantId: existing.tenantId, status: "ACTIVE" },
      });
      if (activeCount <= 1) {
        throw domainError("COMPANY_LAST_ACTIVE", { status: "last_active" });
      }
    }
    const updated = await db.company.update({
      where: { id: existing.id },
      data: { status: data.status },
    });
    await writeAudit(db, {
      ctx: actor,
      tenantId: existing.tenantId,
      companyId: existing.id,
      action:
        data.status === "ACTIVE" ? "COMPANY_ACTIVATED" : "COMPANY_ARCHIVED",
      entityType: "Company",
      entityId: existing.id,
      before: serializeCompany(existing),
      after: serializeCompany(updated),
    });
    return updated;
  });
}
