import type { Prisma } from "@/generated/prisma/client";
import type { ActorContext } from "@/lib/identity/actor-core";
import { assertTenant, requirePermission } from "@/lib/identity/authorize";
import {
  assertEmployeeInScope,
  employeeScopeWhere,
} from "@/lib/identity/scope";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError } from "@/lib/platform/errors";
import { requireActorIdentity } from "./schemas";
import {
  serializeSchedule,
  serializeShift,
  serializeSite,
  type ScheduleView,
  type ShiftView,
  type SiteView,
} from "./serialize";

function readDb(tx?: Prisma.TransactionClient): Prisma.TransactionClient {
  return tx ?? (getPlatformPrisma() as unknown as Prisma.TransactionClient);
}

type SiteFilter = {
  companyId?: string;
  active?: boolean;
};

type ShiftFilter = {
  companyId?: string;
  active?: boolean;
};

type ScheduleFilter = {
  employeeId?: string;
  shiftId?: string;
  active?: boolean;
};

export async function listSites(
  actor: ActorContext,
  filters: SiteFilter = {},
  tx?: Prisma.TransactionClient,
): Promise<SiteView[]> {
  requireActorIdentity(actor);
  requirePermission(actor, "hris.attendance.read", {
    tenantId: actor.tenantId,
  });
  if (filters.companyId) {
    requirePermission(actor, "hris.attendance.read", {
      tenantId: actor.tenantId,
      companyId: filters.companyId,
    });
  }
  const companyIds = filters.companyId
    ? [filters.companyId]
    : (actor.companyIds ?? []);
  if (companyIds.length === 0) return [];
  const db = readDb(tx);
  const sites = await db.workSite.findMany({
    where: {
      tenantId: actor.tenantId,
      companyId: { in: companyIds },
      ...(filters.active !== undefined ? { active: filters.active } : {}),
    },
    orderBy: [{ name: "asc" }, { id: "asc" }],
  });
  return sites.map(serializeSite);
}

export async function getSite(
  actor: ActorContext,
  siteId: string,
  tx?: Prisma.TransactionClient,
): Promise<SiteView> {
  requireActorIdentity(actor);
  if (typeof siteId !== "string" || siteId.length === 0) {
    throw domainError("VALIDATION_FAILED", { siteId: "must_not_be_empty" });
  }
  const db = readDb(tx);
  const site = await db.workSite.findUnique({ where: { id: siteId } });
  if (!site) {
    throw domainError("NOT_FOUND", { siteId: "not_found" });
  }
  assertTenant(actor, site.tenantId);
  requirePermission(actor, "hris.attendance.read", {
    tenantId: site.tenantId,
    companyId: site.companyId,
  });
  return serializeSite(site);
}

export async function listShifts(
  actor: ActorContext,
  filters: ShiftFilter = {},
  tx?: Prisma.TransactionClient,
): Promise<ShiftView[]> {
  requireActorIdentity(actor);
  requirePermission(actor, "hris.attendance.read", {
    tenantId: actor.tenantId,
  });
  if (filters.companyId) {
    requirePermission(actor, "hris.attendance.read", {
      tenantId: actor.tenantId,
      companyId: filters.companyId,
    });
  }
  const companyIds = filters.companyId
    ? [filters.companyId]
    : (actor.companyIds ?? []);
  if (companyIds.length === 0) return [];
  const db = readDb(tx);
  const shifts = await db.shift.findMany({
    where: {
      tenantId: actor.tenantId,
      ...(filters.companyId
        ? { companyId: filters.companyId }
        : {
            OR: [{ companyId: { in: companyIds } }, { companyId: null }],
          }),
      ...(filters.active !== undefined ? { active: filters.active } : {}),
    },
    orderBy: [{ code: "asc" }, { id: "asc" }],
  });
  return shifts.map(serializeShift);
}

export async function getShift(
  actor: ActorContext,
  shiftId: string,
  tx?: Prisma.TransactionClient,
): Promise<ShiftView> {
  requireActorIdentity(actor);
  if (typeof shiftId !== "string" || shiftId.length === 0) {
    throw domainError("VALIDATION_FAILED", { shiftId: "must_not_be_empty" });
  }
  const db = readDb(tx);
  const shift = await db.shift.findUnique({ where: { id: shiftId } });
  if (!shift) {
    throw domainError("NOT_FOUND", { shiftId: "not_found" });
  }
  assertTenant(actor, shift.tenantId);
  requirePermission(actor, "hris.attendance.read", {
    tenantId: shift.tenantId,
    ...(shift.companyId ? { companyId: shift.companyId } : {}),
  });
  return serializeShift(shift);
}

export async function listSchedules(
  actor: ActorContext,
  filters: ScheduleFilter = {},
  tx?: Prisma.TransactionClient,
): Promise<ScheduleView[]> {
  requireActorIdentity(actor);
  requirePermission(actor, "hris.attendance.read", {
    tenantId: actor.tenantId,
  });
  const db = readDb(tx);
  const employeeScope = await employeeScopeWhere(actor, db);
  const conditions: Prisma.WorkScheduleWhereInput[] = [
    { tenantId: actor.tenantId },
    { employee: employeeScope },
  ];
  if (filters.employeeId) conditions.push({ employeeId: filters.employeeId });
  if (filters.shiftId) conditions.push({ shiftId: filters.shiftId });
  const schedules = await db.workSchedule.findMany({
    where: {
      AND: conditions,
      ...(filters.active !== undefined ? { active: filters.active } : {}),
    },
    orderBy: [{ effectiveFrom: "desc" }, { id: "asc" }],
  });
  return schedules.map(serializeSchedule);
}

export async function getSchedule(
  actor: ActorContext,
  scheduleId: string,
  tx?: Prisma.TransactionClient,
): Promise<ScheduleView> {
  requireActorIdentity(actor);
  if (typeof scheduleId !== "string" || scheduleId.length === 0) {
    throw domainError("VALIDATION_FAILED", {
      scheduleId: "must_not_be_empty",
    });
  }
  const db = readDb(tx);
  const schedule = await db.workSchedule.findUnique({
    where: { id: scheduleId },
  });
  if (!schedule) {
    throw domainError("NOT_FOUND", { scheduleId: "not_found" });
  }
  assertTenant(actor, schedule.tenantId);
  requirePermission(actor, "hris.attendance.read", {
    tenantId: schedule.tenantId,
  });
  await assertEmployeeInScope(actor, schedule.employeeId, db);
  return serializeSchedule(schedule);
}
