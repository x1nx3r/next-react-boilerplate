import type { Prisma } from "@/generated/prisma/client";
import { writeAudit } from "@/lib/audit/write";
import { notify } from "@/lib/notifications/notify";
import { getPlatformPrisma } from "@/lib/platform/db";
import {
  loadEventsForWorkDate,
  resolveAttendanceTimezone,
  type AttendanceDb,
  type AttendanceEmployee,
} from "./context";
import { recomputeAttendanceDayForEmployee } from "./day";
import { serializeAttendanceException } from "./serialize";
import {
  addDaysToDateOnly,
  isoWeekdayForDateOnly,
  localDateString,
  shiftEndInstantUtc,
  utcDateFromDateOnly,
} from "./time";

export type MissingPunchJobResult = {
  created: number;
  skipped: number;
  schedules: number;
};

async function resolveUserIdForEmployee(
  db: AttendanceDb,
  tenantId: string,
  employeeId: string,
): Promise<string | null> {
  const employee = await db.employee.findFirst({
    where: { id: employeeId, tenantId },
    select: { person: { select: { personalEmail: true } } },
  });
  const email = employee?.person?.personalEmail?.trim();
  if (!email) return null;
  const user = await db.user.findFirst({
    where: {
      tenantId,
      status: "ACTIVE",
      email: { equals: email, mode: "insensitive" },
    },
    select: { id: true },
  });
  return user?.id ?? null;
}

async function resolvePrimaryManagerUserId(
  db: AttendanceDb,
  tenantId: string,
  employeeId: string,
  now: Date,
): Promise<string | null> {
  const assignment = await db.reportingAssignment.findFirst({
    where: {
      tenantId,
      employeeId,
      type: "PRIMARY",
      effectiveFrom: { lte: now },
      OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }],
    },
    orderBy: [{ effectiveFrom: "desc" }, { createdAt: "desc" }],
    select: { managerEmployeeId: true },
  });
  if (!assignment) return null;
  return resolveUserIdForEmployee(db, tenantId, assignment.managerEmployeeId);
}

type ScheduleRow = Prisma.WorkScheduleGetPayload<{
  include: {
    shift: true;
    employee: { include: { person: true; company: true; employment: true } };
  };
}>;

async function ensureExceptionForDay(
  db: AttendanceDb,
  schedule: ScheduleRow,
  input: {
    tenantId: string;
    workDate: string;
    timezone: string;
    now: Date;
    tx?: AttendanceDb;
  },
): Promise<"created" | "skipped" | "none"> {
  const shift = schedule.shift;
  if (!shift) return "none";
  const workDateDate = utcDateFromDateOnly(input.workDate);
  if (schedule.effectiveFrom.getTime() > workDateDate.getTime()) return "none";
  if (
    schedule.effectiveTo &&
    schedule.effectiveTo.getTime() < workDateDate.getTime()
  ) {
    return "none";
  }
  if (!schedule.workDays.includes(isoWeekdayForDateOnly(input.workDate))) {
    return "none";
  }
  if (
    shiftEndInstantUtc(input.workDate, shift, input.timezone).getTime() >
    input.now.getTime()
  ) {
    return "none";
  }
  const employee: AttendanceEmployee = schedule.employee;
  const events = await loadEventsForWorkDate(db, {
    tenantId: input.tenantId,
    employeeId: employee.id,
    workDate: input.workDate,
    timezone: input.timezone,
    shift: {
      crossesMidnight: shift.crossesMidnight,
      endMinute: shift.endMinute,
    },
  });
  const clockIns = events.filter((event) => event.eventType === "CLOCK_IN");
  const clockOuts = events.filter((event) => event.eventType === "CLOCK_OUT");
  if (clockIns.length === 0 && clockOuts.length === 0) return "none";
  if (clockIns.length > 0 && clockOuts.length > 0) return "none";
  const type = clockIns.length > 0 ? "MISSING_OUT" : "MISSING_IN";
  const existing = await db.attendanceException.findFirst({
    where: {
      tenantId: input.tenantId,
      employeeId: employee.id,
      workDate: workDateDate,
      type,
    },
    select: { id: true },
  });
  if (existing) return "skipped";
  const created = await db.attendanceException.create({
    data: {
      tenantId: input.tenantId,
      employeeId: employee.id,
      workDate: workDateDate,
      type,
      status: "OPEN",
      detectedAt: input.now,
    },
  });
  await recomputeAttendanceDayForEmployee(
    db,
    employee,
    workDateDate,
    input.now,
  );
  await writeAudit(db, {
    ctx: {
      userId: "system",
      tenantId: input.tenantId,
      permissions: new Set<string>(),
      scopes: [],
      companyIds: [],
      impersonation: null,
      requestId: "attendance.missingPunch",
    },
    tenantId: input.tenantId,
    companyId: employee.companyId,
    action: "ATTENDANCE_EXCEPTION_CREATED",
    entityType: "AttendanceException",
    entityId: created.id,
    after: serializeAttendanceException(created),
  });
  const employeeUserId = await resolveUserIdForEmployee(
    db,
    input.tenantId,
    employee.id,
  );
  const managerUserId = await resolvePrimaryManagerUserId(
    db,
    input.tenantId,
    employee.id,
    input.now,
  );
  const recipients = [employeeUserId, managerUserId].filter(
    (id): id is string => Boolean(id),
  );
  if (recipients.length > 0) {
    await notify(
      {
        tenantId: input.tenantId,
        userIds: [...new Set(recipients)],
        templateCode: "attendance.correction_required",
        variables: {
          work_date: input.workDate,
          employee_name: employee.person.legalName,
          exception_type: type,
        },
      },
      input.tx,
    );
  }
  return "created";
}

/**
 * Daily missing-punch detector. Creates an idempotent OPEN AttendanceException
 * for scheduled days after shift end where exactly one side is missing, and
 * notifies the employee and PRIMARY manager.
 */
export async function runAttendanceMissingPunchJob(
  now: Date = new Date(),
  options: { tx?: AttendanceDb } = {},
): Promise<MissingPunchJobResult> {
  const db: AttendanceDb =
    options.tx ?? (getPlatformPrisma() as unknown as AttendanceDb);
  const schedules = await db.workSchedule.findMany({
    where: {
      active: true,
      employee: { tenant: { status: "ACTIVE" } },
    },
    include: {
      shift: true,
      employee: { include: { person: true, company: true, employment: true } },
    },
    orderBy: [{ id: "asc" }],
  });
  const siteByCompany = new Map<string, string>();
  const result: MissingPunchJobResult = {
    created: 0,
    skipped: 0,
    schedules: schedules.length,
  };
  for (const schedule of schedules) {
    let timezone = siteByCompany.get(schedule.employee.companyId);
    if (timezone === undefined) {
      const site = await db.workSite.findFirst({
        where: {
          tenantId: schedule.tenantId,
          companyId: schedule.employee.companyId,
          active: true,
        },
        orderBy: [{ name: "asc" }, { id: "asc" }],
      });
      timezone = resolveAttendanceTimezone(schedule.employee, site);
      siteByCompany.set(schedule.employee.companyId, timezone);
    }
    const today = localDateString(now, timezone);
    const candidateDates = [today, addDaysToDateOnly(today, -1)];
    for (const workDate of candidateDates) {
      const outcome = await ensureExceptionForDay(db, schedule, {
        tenantId: schedule.tenantId,
        workDate,
        timezone,
        now,
        tx: options.tx,
      });
      if (outcome === "created") result.created += 1;
      if (outcome === "skipped") result.skipped += 1;
    }
  }
  return result;
}
