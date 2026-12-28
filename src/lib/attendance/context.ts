import type {
  AttendanceEvent,
  Prisma,
  Shift,
  WorkSchedule,
  WorkSite,
} from "@/generated/prisma/client";
import type { ActorContext } from "@/lib/identity/actor-core";
import { assertTenant } from "@/lib/identity/authorize";
import {
  assertEmployeeInScope,
  resolveActorEmployeeId,
  type ScopeDb,
} from "@/lib/identity/scope";
import { domainError } from "@/lib/platform/errors";
import { attendanceError } from "./schemas";
import {
  DEFAULT_ATTENDANCE_TIMEZONE,
  addDaysToDateOnly,
  localDateString,
  localMidnightUtc,
  localMinutesOfInstant,
  resolveWorkDateForInstant,
  utcDateFromDateOnly,
} from "./time";

export type AttendanceDb = Prisma.TransactionClient;

export type AttendanceEmployee = Prisma.EmployeeGetPayload<{
  include: { person: true; company: true; employment: true };
}>;

export type ScheduleWithShift = WorkSchedule & { shift: Shift | null };

export async function loadAttendanceEmployee(
  db: AttendanceDb,
  employeeId: string,
): Promise<AttendanceEmployee | null> {
  return db.employee.findUnique({
    where: { id: employeeId },
    include: { person: true, company: true, employment: true },
  });
}

/**
 * Loads an employee and enforces tenant + employee scope. Cross-tenant ids
 * return TENANT_SCOPE_VIOLATION without leaking existence.
 */
export async function assertEmployeeAccessible(
  db: AttendanceDb,
  actor: ActorContext,
  employeeId: string,
): Promise<AttendanceEmployee> {
  if (typeof employeeId !== "string" || employeeId.trim().length === 0) {
    throw domainError("VALIDATION_FAILED", {
      employeeId: "must_not_be_empty",
    });
  }
  const employee = await loadAttendanceEmployee(db, employeeId);
  if (!employee) {
    throw attendanceError("NOT_FOUND", 404, { employeeId: "not_found" });
  }
  assertTenant(actor, employee.tenantId);
  await assertEmployeeInScope(actor, employeeId, db as unknown as ScopeDb);
  return employee;
}

export async function resolveOwnEmployee(
  db: AttendanceDb,
  actor: ActorContext,
): Promise<AttendanceEmployee> {
  const employeeId = await resolveActorEmployeeId(
    actor,
    db as unknown as ScopeDb,
  );
  if (!employeeId) {
    throw attendanceError("NOT_FOUND", 404, { employeeId: "not_found" });
  }
  const employee = await loadAttendanceEmployee(db, employeeId);
  if (!employee || employee.tenantId !== actor.tenantId) {
    throw attendanceError("NOT_FOUND", 404, { employeeId: "not_found" });
  }
  return employee;
}

export async function findPunchSite(
  db: AttendanceDb,
  actorTenantId: string,
  employee: AttendanceEmployee,
  siteId?: string | null,
): Promise<WorkSite | null> {
  if (siteId) {
    const site = await db.workSite.findUnique({ where: { id: siteId } });
    if (!site) {
      throw attendanceError("NOT_FOUND", 404, { siteId: "not_found" });
    }
    assertTenant({ tenantId: actorTenantId, permissions: [] }, site.tenantId);
    if (site.companyId !== employee.companyId) {
      throw domainError("VALIDATION_FAILED", {
        siteId: "not_in_employee_company",
      });
    }
    return site;
  }
  return db.workSite.findFirst({
    where: {
      tenantId: employee.tenantId,
      companyId: employee.companyId,
      active: true,
    },
    orderBy: [{ name: "asc" }, { id: "asc" }],
  });
}

export function resolveAttendanceTimezone(
  employee: AttendanceEmployee,
  site?: WorkSite | null,
): string {
  return (
    site?.timezone?.trim() ||
    employee.company?.timezone?.trim() ||
    DEFAULT_ATTENDANCE_TIMEZONE
  );
}

export async function findScheduleForDate(
  db: AttendanceDb,
  employeeId: string,
  tenantId: string,
  workDate: Date,
): Promise<ScheduleWithShift | null> {
  const employee = await db.employee.findFirst({
    where: { id: employeeId, tenantId },
    select: {
      id: true,
      tenantId: true,
      companyId: true,
      employment: { select: { orgUnitId: true } },
    },
  });
  if (!employee) return null;
  return findScheduleForEmployee(db, employee, workDate);
}

export async function findScheduleForEmployee(
  db: AttendanceDb,
  employee: {
    id: string;
    tenantId: string;
    companyId: string;
    employment?: { orgUnitId: string | null } | null;
  },
  workDate: Date,
): Promise<ScheduleWithShift | null> {
  const companyId = employee.companyId;
  const orgUnitId = employee.employment?.orgUnitId ?? null;
  const ancestors: string[] = [];
  if (orgUnitId) {
    const units = await db.organizationUnit.findMany({
      where: { tenantId: employee.tenantId, companyId },
      select: { id: true, parentId: true },
    });
    const parentById = new Map(units.map((unit) => [unit.id, unit.parentId]));
    const seen = new Set<string>();
    let current: string | null = orgUnitId;
    while (current && !seen.has(current)) {
      seen.add(current);
      ancestors.push(current);
      current = parentById.get(current) ?? null;
    }
  }
  const scopeFilters: Prisma.WorkScheduleWhereInput[] = [
    { scopeType: "EMPLOYEE", employeeId: employee.id },
    { scopeType: "COMPANY" },
  ];
  if (ancestors.length > 0) {
    scopeFilters.push({
      scopeType: "ORG_UNIT",
      targets: { some: { orgUnitId: { in: ancestors } } },
    });
  }
  const candidates = await db.workSchedule.findMany({
    where: {
      tenantId: employee.tenantId,
      companyId,
      active: true,
      AND: [
        { OR: scopeFilters },
        { effectiveFrom: { lte: workDate } },
        { OR: [{ effectiveTo: null }, { effectiveTo: { gte: workDate } }] },
      ],
    },
    include: { shift: true, targets: { select: { orgUnitId: true } } },
    orderBy: [{ effectiveFrom: "desc" }, { createdAt: "desc" }, { id: "asc" }],
  });
  if (candidates.length === 0) return null;
  const ranked = candidates
    .map((candidate) => {
      let rank = Number.POSITIVE_INFINITY;
      if (candidate.scopeType === "EMPLOYEE") {
        rank = 0;
      } else if (candidate.scopeType === "ORG_UNIT") {
        const matchIndexes = candidate.targets
          .map((target) => ancestors.indexOf(target.orgUnitId))
          .filter((index) => index >= 0);
        if (matchIndexes.length > 0) {
          rank = 1 + Math.min(...matchIndexes);
        }
      } else if (candidate.scopeType === "COMPANY") {
        rank = 10_000;
      }
      return { candidate, rank };
    })
    .filter((entry) => Number.isFinite(entry.rank))
    .sort((left, right) => left.rank - right.rank);
  return ranked[0]?.candidate ?? null;
}

export type AttendanceInstantContext = {
  timezone: string;
  site: WorkSite | null;
  workDate: string;
  workDateDate: Date;
  schedule: ScheduleWithShift | null;
  shift: Shift | null;
};

/**
 * Resolves the site timezone, covering schedule and attributed work date for
 * an instant (punch/ingest/manual event). Overnight shifts attribute early
 * morning punches to the previous calendar date's schedule.
 */
export async function resolveInstantContext(
  db: AttendanceDb,
  employee: AttendanceEmployee,
  instant: Date,
  options: { siteId?: string | null; tenantId?: string } = {},
): Promise<AttendanceInstantContext> {
  const site = await findPunchSite(
    db,
    options.tenantId ?? employee.tenantId,
    employee,
    options.siteId ?? null,
  );
  const timezone = resolveAttendanceTimezone(employee, site);
  const localDate = localDateString(instant, timezone);
  let workDate = localDate;
  let workDateDate = utcDateFromDateOnly(workDate);
  let schedule = await findScheduleForDate(
    db,
    employee.id,
    employee.tenantId,
    workDateDate,
  );
  let shift = schedule?.shift ?? null;
  if (
    shift?.crossesMidnight &&
    localMinutesOfInstant(instant, timezone) <= shift.endMinute
  ) {
    workDate = addDaysToDateOnly(localDate, -1);
    workDateDate = utcDateFromDateOnly(workDate);
    const previousSchedule = await findScheduleForDate(
      db,
      employee.id,
      employee.tenantId,
      workDateDate,
    );
    if (previousSchedule) {
      schedule = previousSchedule;
      shift = previousSchedule.shift ?? shift;
    }
  }
  return { timezone, site, workDate, workDateDate, schedule, shift };
}

export async function loadEventsForWorkDate(
  db: AttendanceDb,
  input: {
    tenantId: string;
    employeeId: string;
    workDate: string;
    timezone: string;
    shift: Pick<Shift, "crossesMidnight" | "endMinute"> | null;
  },
): Promise<AttendanceEvent[]> {
  const lower = new Date(
    localMidnightUtc(input.workDate, input.timezone).getTime() - 86_400_000,
  );
  const upper = new Date(
    localMidnightUtc(
      addDaysToDateOnly(input.workDate, 2),
      input.timezone,
    ).getTime(),
  );
  const events = await db.attendanceEvent.findMany({
    where: {
      tenantId: input.tenantId,
      employeeId: input.employeeId,
      occurredAt: { gte: lower, lte: upper },
      normalizedStatus: "VALID",
    },
    orderBy: [{ occurredAt: "asc" }, { id: "asc" }],
  });
  return events.filter(
    (event) =>
      resolveWorkDateForInstant(
        event.occurredAt,
        input.timezone,
        input.shift,
      ) === input.workDate,
  );
}
