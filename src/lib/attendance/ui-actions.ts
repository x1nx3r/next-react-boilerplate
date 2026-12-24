"use server";
import { revalidatePath } from "next/cache";
import {
  archiveScheduleInputSchema,
  archiveShiftInputSchema,
  archiveSiteInputSchema,
  resolveAttendanceActionError,
  scheduleFormSchema,
  shiftFormSchema,
  siteFormSchema,
  updateScheduleInputSchema,
  updateShiftInputSchema,
  updateSiteInputSchema,
} from "@/components/attendance/schemas";
import { PermissionError } from "@/lib/identity/authorize";
import { DomainError } from "@/lib/platform/errors";
import { ActionError, permissionActionClient } from "@/lib/safe-action";
import { timeToMinutes } from "./rules";
import { archiveSchedule, createSchedule, updateSchedule } from "./schedules";
import { archiveShift, createShift, updateShift } from "./shifts";
import { archiveSite, createSite, updateSite } from "./sites";

const ATTENDANCE_PATH = "/attendance";

function rethrowActionError(error: unknown): never {
  if (error instanceof PermissionError) {
    throw new ActionError("errors.forbidden");
  }
  if (error instanceof DomainError) {
    if (
      error.code === "FORBIDDEN_SCOPE" ||
      error.code === "TENANT_SCOPE_VIOLATION"
    ) {
      throw new ActionError("errors.forbidden");
    }
    if (error.code === "UNAUTHORIZED") {
      throw new ActionError("errors.unauthorized");
    }
    throw new ActionError(resolveAttendanceActionError(error.code));
  }
  throw new ActionError("errors.unexpected");
}

function toMinutes(value: string): number {
  return timeToMinutes(value) ?? 0;
}

export const createSiteAction = permissionActionClient(
  "hris.attendance.site.manage",
)
  .inputSchema(siteFormSchema)
  .action(async ({ parsedInput, ctx }) => {
    try {
      await createSite(ctx.actor, {
        companyId: parsedInput.companyId,
        name: parsedInput.name,
        address: parsedInput.address.length > 0 ? parsedInput.address : null,
        timezone: parsedInput.timezone,
        latitude: parsedInput.latitude,
        longitude: parsedInput.longitude,
        radiusM: parsedInput.radiusM,
        active: parsedInput.active,
      });
    } catch (error) {
      rethrowActionError(error);
    }
    revalidatePath(ATTENDANCE_PATH);
    return { ok: true };
  });

export const updateSiteAction = permissionActionClient(
  "hris.attendance.site.manage",
)
  .inputSchema(updateSiteInputSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { siteId, ...values } = parsedInput;
    try {
      await updateSite(ctx.actor, siteId, {
        companyId: values.companyId,
        name: values.name,
        address: values.address.length > 0 ? values.address : null,
        timezone: values.timezone,
        latitude: values.latitude,
        longitude: values.longitude,
        radiusM: values.radiusM,
        active: values.active,
      });
    } catch (error) {
      rethrowActionError(error);
    }
    revalidatePath(ATTENDANCE_PATH);
    return { ok: true };
  });

export const archiveSiteAction = permissionActionClient(
  "hris.attendance.site.manage",
)
  .inputSchema(archiveSiteInputSchema)
  .action(async ({ parsedInput, ctx }) => {
    try {
      await archiveSite(ctx.actor, parsedInput.siteId);
    } catch (error) {
      rethrowActionError(error);
    }
    revalidatePath(ATTENDANCE_PATH);
    return { ok: true };
  });

export const createShiftAction = permissionActionClient(
  "hris.attendance.schedule.manage",
)
  .inputSchema(shiftFormSchema)
  .action(async ({ parsedInput, ctx }) => {
    try {
      await createShift(ctx.actor, {
        code: parsedInput.code,
        name: parsedInput.name,
        companyId: parsedInput.companyId,
        startMinute: toMinutes(parsedInput.startTime),
        endMinute: toMinutes(parsedInput.endTime),
        crossesMidnight: parsedInput.crossesMidnight,
        breakMinutes: parsedInput.breakMinutes,
        lateToleranceMinutes: parsedInput.lateToleranceMinutes,
        active: parsedInput.active,
      });
    } catch (error) {
      rethrowActionError(error);
    }
    revalidatePath(ATTENDANCE_PATH);
    return { ok: true };
  });

export const updateShiftAction = permissionActionClient(
  "hris.attendance.schedule.manage",
)
  .inputSchema(updateShiftInputSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { shiftId, ...values } = parsedInput;
    try {
      await updateShift(ctx.actor, shiftId, {
        code: values.code,
        name: values.name,
        companyId: values.companyId,
        startMinute: toMinutes(values.startTime),
        endMinute: toMinutes(values.endTime),
        crossesMidnight: values.crossesMidnight,
        breakMinutes: values.breakMinutes,
        lateToleranceMinutes: values.lateToleranceMinutes,
        active: values.active,
      });
    } catch (error) {
      rethrowActionError(error);
    }
    revalidatePath(ATTENDANCE_PATH);
    return { ok: true };
  });

export const archiveShiftAction = permissionActionClient(
  "hris.attendance.schedule.manage",
)
  .inputSchema(archiveShiftInputSchema)
  .action(async ({ parsedInput, ctx }) => {
    try {
      await archiveShift(ctx.actor, parsedInput.shiftId);
    } catch (error) {
      rethrowActionError(error);
    }
    revalidatePath(ATTENDANCE_PATH);
    return { ok: true };
  });

export const createScheduleAction = permissionActionClient(
  "hris.attendance.schedule.manage",
)
  .inputSchema(scheduleFormSchema)
  .action(async ({ parsedInput, ctx }) => {
    try {
      await createSchedule(ctx.actor, {
        employeeId: parsedInput.employeeId,
        shiftId: parsedInput.shiftId,
        effectiveFrom: parsedInput.effectiveFrom,
        effectiveTo:
          parsedInput.effectiveTo.length > 0 ? parsedInput.effectiveTo : null,
        workDays: parsedInput.workDays,
        active: parsedInput.active,
      });
    } catch (error) {
      rethrowActionError(error);
    }
    revalidatePath(ATTENDANCE_PATH);
    return { ok: true };
  });

export const updateScheduleAction = permissionActionClient(
  "hris.attendance.schedule.manage",
)
  .inputSchema(updateScheduleInputSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { scheduleId, ...values } = parsedInput;
    try {
      await updateSchedule(ctx.actor, scheduleId, {
        shiftId: values.shiftId,
        effectiveFrom: values.effectiveFrom,
        effectiveTo: values.effectiveTo.length > 0 ? values.effectiveTo : null,
        workDays: values.workDays,
        active: values.active,
      });
    } catch (error) {
      rethrowActionError(error);
    }
    revalidatePath(ATTENDANCE_PATH);
    return { ok: true };
  });

export const archiveScheduleAction = permissionActionClient(
  "hris.attendance.schedule.manage",
)
  .inputSchema(archiveScheduleInputSchema)
  .action(async ({ parsedInput, ctx }) => {
    try {
      await archiveSchedule(ctx.actor, parsedInput.scheduleId);
    } catch (error) {
      rethrowActionError(error);
    }
    revalidatePath(ATTENDANCE_PATH);
    return { ok: true };
  });
