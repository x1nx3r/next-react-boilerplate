import type { AttendanceDay } from "@/generated/prisma/client";
import { getConfig } from "@/lib/platform/config";
import {
  findPunchSite,
  findScheduleForDate,
  loadAttendanceEmployee,
  loadEventsForWorkDate,
  resolveAttendanceTimezone,
  type AttendanceDb,
  type AttendanceEmployee,
} from "./context";
import { computeAttendanceDay } from "./day-computation";
import { serializeAttendanceDay, type AttendanceDayView } from "./serialize";
import { parseDateOnly } from "./schemas";
import { dateOnlyStringFromUtcDate, utcDateFromDateOnly } from "./time";

export type RecomputeAttendanceDayInput = {
  tenantId: string;
  employeeId: string;
  workDate: Date | string;
  now?: Date;
};

async function loadHolidayList(
  db: AttendanceDb,
  tenantId: string,
  companyId: string,
): Promise<string[]> {
  const value = await getConfig<unknown>(
    tenantId,
    companyId,
    "ATTENDANCE",
    "holidays",
    db,
  );
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string");
}

async function loadWorkingWeek(
  db: AttendanceDb,
  tenantId: string,
  companyId: string,
): Promise<number[]> {
  const value = await getConfig<unknown>(
    tenantId,
    companyId,
    "EMPLOYMENT",
    "working_week",
    db,
  );
  if (
    Array.isArray(value) &&
    value.every(
      (day) =>
        typeof day === "number" &&
        Number.isInteger(day) &&
        day >= 1 &&
        day <= 7,
    )
  ) {
    return value as number[];
  }
  return [1, 2, 3, 4, 5];
}

/**
 * Recomputes and upserts the derived AttendanceDay from valid events, the
 * covering schedule/shift, approved leave, holidays and config. System helper.
 */
/**
 * Serializes all AttendanceDay writes for one employee/workDate across
 * punches, ingest, corrections and leave projections.
 */
export async function lockAttendanceDay(
  db: unknown,
  tenantId: string,
  employeeId: string,
  workDate: string,
): Promise<void> {
  const raw = db as { $queryRawUnsafe?: unknown };
  if (typeof raw.$queryRawUnsafe !== "function") return;
  const client = db as AttendanceDb;
  await client.$queryRawUnsafe(
    "SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2))::text",
    tenantId,
    `${employeeId}:${workDate}`,
  );
}
export async function recomputeAttendanceDay(
  db: AttendanceDb,
  input: RecomputeAttendanceDayInput,
): Promise<AttendanceDayView> {
  const now = input.now ?? new Date();
  const employee = await loadAttendanceEmployee(db, input.employeeId);
  if (!employee || employee.tenantId !== input.tenantId) {
    throw new Error("Attendance employee not found for day recomputation.");
  }
  return recomputeAttendanceDayForEmployee(db, employee, input.workDate, now);
}

export async function recomputeAttendanceDayForEmployee(
  db: AttendanceDb,
  employee: AttendanceEmployee,
  workDateInput: Date | string,
  now: Date = new Date(),
): Promise<AttendanceDayView> {
  const date =
    typeof workDateInput === "string"
      ? parseDateOnly(workDateInput, "workDate")
      : workDateInput;
  const workDate = dateOnlyStringFromUtcDate(date);
  const workDateDate = utcDateFromDateOnly(workDate);
  // Serialize day recomputation per employee/workDate so concurrent punches or
  // ingest batches do not race on the AttendanceDay unique key or persist a
  // stale event snapshot.
  await lockAttendanceDay(db, employee.tenantId, employee.id, workDate);
  const site = await findPunchSite(db, employee.tenantId, employee, null);
  const timezone = resolveAttendanceTimezone(employee, site);
  const schedule = await findScheduleForDate(
    db,
    employee.id,
    employee.tenantId,
    workDateDate,
  );
  const shift = schedule?.shift ?? null;
  const [events, holidays, workingWeek, approvedLeave] = await Promise.all([
    loadEventsForWorkDate(db, {
      tenantId: employee.tenantId,
      employeeId: employee.id,
      workDate,
      timezone,
      shift,
    }),
    loadHolidayList(db, employee.tenantId, employee.companyId),
    loadWorkingWeek(db, employee.tenantId, employee.companyId),
    db.leaveRequest.findFirst({
      where: {
        tenantId: employee.tenantId,
        employeeId: employee.id,
        status: "APPROVED",
        startDate: { lte: workDateDate },
        endDate: { gte: workDateDate },
      },
      select: { id: true },
    }),
  ]);
  const computed = computeAttendanceDay({
    workDate,
    timeZone: timezone,
    shift: shift
      ? {
          startMinute: shift.startMinute,
          endMinute: shift.endMinute,
          crossesMidnight: shift.crossesMidnight,
          breakMinutes: shift.breakMinutes,
          lateToleranceMinutes: shift.lateToleranceMinutes,
        }
      : null,
    hasSchedule: Boolean(schedule),
    workDays: schedule ? [...schedule.workDays] : workingWeek,
    isHoliday: holidays.includes(workDate),
    hasApprovedLeave: Boolean(approvedLeave),
    events: events.map((event) => ({
      eventType: event.eventType,
      occurredAt: event.occurredAt,
      workMode: event.workMode,
      geofenceResult: event.geofenceResult,
      normalizedStatus: event.normalizedStatus,
    })),
    now,
  });
  const data = {
    tenantId: employee.tenantId,
    employeeId: employee.id,
    timezone: computed.timezone,
    clockInAt: computed.clockInAt,
    clockOutAt: computed.clockOutAt,
    workedMinutes: computed.workedMinutes,
    lateMinutes: computed.lateMinutes,
    dayStatus: computed.dayStatus,
    workMode: computed.workMode,
    geofenceResult: computed.geofenceResult,
    computedAt: now,
  };
  const existing = await db.attendanceDay.findUnique({
    where: {
      employeeId_workDate: {
        employeeId: employee.id,
        workDate: workDateDate,
      },
    },
  });
  const row: AttendanceDay = existing
    ? await db.attendanceDay.update({
        where: { id: existing.id },
        data: { ...data, version: existing.version + 1 },
      })
    : await db.attendanceDay.create({
        data: {
          ...data,
          workDate: workDateDate,
          version: 0,
        },
      });
  return serializeAttendanceDay(row);
}
