import type { Prisma } from "@/generated/prisma/client";
import type { ActorContext } from "@/lib/identity/actor-core";
import { resolveCompanyWideIds } from "@/lib/identity/actor-core";
import { can, PermissionError } from "@/lib/identity/authorize";
import { assertEmployeeInScope, type ScopeDb } from "@/lib/identity/scope";
import { domainError } from "@/lib/platform/errors";

/**
 * Company ids the actor may treat as company-wide scope. Payroll list and
 * admin paths must use this helper instead of actor.companyIds so narrow
 * scopes (OWN/DIRECT_REPORTS/DEPARTMENT) never widen to the whole company.
 */
export function companyWideIds(actor: ActorContext): string[] {
  return resolveCompanyWideIds({
    scopes: actor.scopes ?? [],
    companyIds: actor.companyIds ?? [],
  });
}

export function assertPayrollWritable(actor: ActorContext): void {
  if (actor.impersonation?.mode === "READ_ONLY") {
    throw domainError(
      "FORBIDDEN_SCOPE",
      undefined,
      "Read-only impersonation cannot modify payroll records.",
    );
  }
}

export function canViewSalary(actor: ActorContext): boolean {
  return can(actor, "hris.salary.view", { tenantId: actor.tenantId });
}

export async function assertCompanyAccess(
  db: Prisma.TransactionClient,
  actor: ActorContext,
  companyId: string,
): Promise<{
  id: string;
  tenantId: string;
  timezone: string;
  currency: string;
}> {
  const company = await db.company.findUnique({
    where: { id: companyId },
    select: { id: true, tenantId: true, timezone: true, currency: true },
  });
  if (!company) throw domainError("NOT_FOUND");
  if (company.tenantId !== actor.tenantId) {
    throw domainError("TENANT_SCOPE_VIOLATION");
  }
  if (!companyWideIds(actor).includes(company.id)) {
    throw domainError("FORBIDDEN_SCOPE");
  }
  return company;
}

export async function assertEmployeeAccess(
  db: Prisma.TransactionClient,
  actor: ActorContext,
  employeeId: string,
): Promise<{ id: string; tenantId: string; companyId: string }> {
  const employee = await db.employee.findUnique({
    where: { id: employeeId },
    select: {
      id: true,
      tenantId: true,
      companyId: true,
      employment: { select: { companyId: true } },
    },
  });
  if (!employee) throw domainError("NOT_FOUND");
  if (employee.tenantId !== actor.tenantId) {
    throw domainError("TENANT_SCOPE_VIOLATION");
  }
  try {
    await assertEmployeeInScope(actor, employeeId, db as unknown as ScopeDb);
  } catch (error) {
    if (error instanceof PermissionError && error.code === "FORBIDDEN_SCOPE") {
      throw domainError("FORBIDDEN_SCOPE");
    }
    throw error;
  }
  const effectiveCompanyId =
    employee.employment?.companyId ?? employee.companyId;
  return {
    id: employee.id,
    tenantId: employee.tenantId,
    companyId: effectiveCompanyId,
  };
}
