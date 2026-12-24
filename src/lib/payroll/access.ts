import type { Prisma } from "@/generated/prisma/client";
import type { ActorContext } from "@/lib/identity/actor-core";
import { can } from "@/lib/identity/authorize";
import { domainError } from "@/lib/platform/errors";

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
  if (!actor.companyIds.includes(company.id)) {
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
  const effectiveCompanyId =
    employee.employment?.companyId ?? employee.companyId;
  const inScope =
    actor.companyIds.includes(employee.companyId) ||
    actor.companyIds.includes(effectiveCompanyId);
  if (!inScope) throw domainError("FORBIDDEN_SCOPE");
  return {
    id: employee.id,
    tenantId: employee.tenantId,
    companyId: effectiveCompanyId,
  };
}
