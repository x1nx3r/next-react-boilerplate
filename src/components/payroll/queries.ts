import "server-only";
import { prisma } from "@/lib/db/prisma";
import type { ActorContext } from "@/lib/identity/actor-core";
import { can } from "@/lib/identity/authorize";
import {
  employeeScopeWhere,
  resolveActorEmployeeId,
} from "@/lib/identity/scope";
import type {
  AdjustableRunOption,
  PayrollCompanyOption,
  PayrollCompensationEmployee,
  PayrollEmployeeLabel,
  PayrollPeriodOption,
} from "./types";

export async function listPayrollCompanies(
  actor: ActorContext,
): Promise<PayrollCompanyOption[]> {
  if (
    !can(actor, "hris.payroll.period.manage") ||
    actor.companyIds.length === 0
  ) {
    return [];
  }
  return prisma.company.findMany({
    where: { tenantId: actor.tenantId, id: { in: actor.companyIds } },
    select: {
      id: true,
      code: true,
      name: true,
      timezone: true,
      currency: true,
    },
    orderBy: { code: "asc" },
  });
}

export async function getPayrollCompanyMap(
  actor: ActorContext,
): Promise<Map<string, PayrollCompanyOption>> {
  if (actor.companyIds.length === 0) return new Map();
  const companies = await prisma.company.findMany({
    where: { tenantId: actor.tenantId, id: { in: actor.companyIds } },
    select: {
      id: true,
      code: true,
      name: true,
      timezone: true,
      currency: true,
    },
    orderBy: { code: "asc" },
  });
  return new Map(companies.map((company) => [company.id, company]));
}

export async function listPayrollPeriodOptions(
  actor: ActorContext,
): Promise<PayrollPeriodOption[]> {
  if (
    !can(actor, "hris.payroll.period.read") &&
    !can(actor, "hris.payroll.run.execute") &&
    !can(actor, "hris.payroll.run.read")
  ) {
    return [];
  }
  if (actor.companyIds.length === 0) return [];
  const periods = await prisma.payrollPeriod.findMany({
    where: {
      tenantId: actor.tenantId,
      companyId: { in: actor.companyIds },
    },
    include: { company: { select: { name: true } } },
    orderBy: [{ periodMonth: "desc" }, { id: "desc" }],
    take: 200,
  });
  return periods.map((period) => ({
    id: period.id,
    companyId: period.companyId,
    companyName: period.company.name,
    periodMonth: period.periodMonth,
    status: period.status,
    cutOffDate: period.cutOffDate.toISOString().slice(0, 10),
    closedAt: period.closedAt ? period.closedAt.toISOString() : null,
  }));
}

export async function getPayrollEmployeeLabels(
  actor: ActorContext,
  employeeIds: readonly string[],
): Promise<Map<string, PayrollEmployeeLabel>> {
  const uniqueIds = [...new Set(employeeIds.filter(Boolean))];
  if (uniqueIds.length === 0) return new Map();
  const employees = await prisma.employee.findMany({
    where: { tenantId: actor.tenantId, id: { in: uniqueIds } },
    select: {
      id: true,
      employeeCode: true,
      person: { select: { legalName: true } },
    },
  });
  return new Map(
    employees.map((employee) => [
      employee.id,
      {
        id: employee.id,
        employeeCode: employee.employeeCode,
        name: employee.person.legalName,
      },
    ]),
  );
}

export type PayrollRunLabel = {
  id: string;
  companyId: string;
  periodMonth: string;
  companyName: string;
  status: string;
  version: number;
};

export async function getPayrollRunLabelMap(
  actor: ActorContext,
  runIds: readonly string[],
): Promise<Map<string, PayrollRunLabel>> {
  const uniqueIds = [...new Set(runIds.filter(Boolean))];
  if (uniqueIds.length === 0 || actor.companyIds.length === 0) return new Map();
  const runs = await prisma.payrollRun.findMany({
    where: {
      tenantId: actor.tenantId,
      id: { in: uniqueIds },
      companyId: { in: actor.companyIds },
    },
    select: {
      id: true,
      companyId: true,
      status: true,
      version: true,
      period: { select: { periodMonth: true } },
      company: { select: { name: true } },
    },
  });
  return new Map(
    runs.map((run) => [
      run.id,
      {
        id: run.id,
        companyId: run.companyId,
        periodMonth: run.period.periodMonth,
        companyName: run.company.name,
        status: run.status,
        version: run.version,
      },
    ]),
  );
}

/** FINALIZED/PAID runs in the actor's companies with their snapshot employees. */
export async function listAdjustableRunOptions(
  actor: ActorContext,
): Promise<AdjustableRunOption[]> {
  if (!can(actor, "hris.payroll.adjust") || actor.companyIds.length === 0) {
    return [];
  }
  const runs = await prisma.payrollRun.findMany({
    where: {
      tenantId: actor.tenantId,
      companyId: { in: actor.companyIds },
      status: { in: ["FINALIZED", "PAID"] },
    },
    include: {
      period: { select: { periodMonth: true } },
      company: { select: { name: true } },
      snapshots: {
        select: {
          employeeId: true,
          employee: {
            select: {
              employeeCode: true,
              person: { select: { legalName: true } },
            },
          },
        },
        orderBy: { employeeId: "asc" },
      },
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 100,
  });
  return runs.map((run) => {
    const seen = new Set<string>();
    const employees: AdjustableRunOption["employees"] = [];
    for (const snapshot of run.snapshots) {
      if (seen.has(snapshot.employeeId)) continue;
      seen.add(snapshot.employeeId);
      employees.push({
        id: snapshot.employeeId,
        label: `${snapshot.employee.employeeCode} — ${snapshot.employee.person.legalName}`,
      });
    }
    return {
      id: run.id,
      periodMonth: run.period.periodMonth,
      companyName: run.company.name,
      runType: run.runType,
      status: run.status,
      expectedVersion: run.version,
      employees,
    };
  });
}

export async function resolveOwnEmployeeId(
  actor: ActorContext,
): Promise<string | null> {
  return resolveActorEmployeeId(actor);
}

/** Employees inside the actor's payroll scope for compensation screens. */
export async function listPayrollCompensationEmployees(
  actor: ActorContext,
): Promise<PayrollCompensationEmployee[]> {
  if (
    !can(actor, "hris.payroll.compensation.read") &&
    !can(actor, "hris.payroll.compensation.manage")
  ) {
    return [];
  }
  const scope = await employeeScopeWhere(actor);
  const rows = await prisma.employee.findMany({
    where: { AND: [{ tenantId: actor.tenantId }, scope] },
    select: {
      id: true,
      employeeCode: true,
      companyId: true,
      employment: { select: { companyId: true } },
      person: { select: { legalName: true } },
    },
    orderBy: { employeeCode: "asc" },
    take: 2000,
  });
  return rows.map((row) => ({
    id: row.id,
    label: `${row.employeeCode} — ${row.person.legalName}`,
    companyId: row.employment?.companyId ?? row.companyId,
  }));
}
