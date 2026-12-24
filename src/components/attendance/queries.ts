import "server-only";
import { prisma } from "@/lib/db/prisma";
import type { ActorContext } from "@/lib/identity/actor-core";
import { can } from "@/lib/identity/authorize";
import { employeeScopeWhere } from "@/lib/identity/scope";
import type { CompanyOption, EmployeeOption } from "./types";

/** Companies visible to an attendance reader for display and selects. */
export async function listAttendanceCompanies(
  actor: ActorContext,
): Promise<CompanyOption[]> {
  if (!can(actor, "hris.attendance.read") || actor.companyIds.length === 0) {
    return [];
  }
  return prisma.company.findMany({
    where: { tenantId: actor.tenantId, id: { in: actor.companyIds } },
    select: { id: true, code: true, name: true },
    orderBy: { code: "asc" },
  });
}

/** Employees in the actor's attendance scope, labelled for schedule selects. */
export async function listAttendanceEmployees(
  actor: ActorContext,
): Promise<EmployeeOption[]> {
  if (!can(actor, "hris.attendance.read")) return [];
  const scope = await employeeScopeWhere(actor);
  const employees = await prisma.employee.findMany({
    where: { AND: [{ tenantId: actor.tenantId }, scope] },
    select: {
      id: true,
      employeeCode: true,
      person: { select: { legalName: true } },
    },
    orderBy: { employeeCode: "asc" },
  });
  return employees.map((employee) => ({
    id: employee.id,
    label: `${employee.employeeCode} — ${employee.person.legalName}`,
  }));
}
