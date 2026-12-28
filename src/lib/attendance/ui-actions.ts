"use server";
import { revalidatePath } from "next/cache";
import {
  adjustLeaveBalanceFormSchema,
  employeeLeaveQuotaFormSchema,
  employeeWfhPolicyFormSchema,
  archiveShiftInputSchema,
  archiveSiteInputSchema,
  leaveTypeFormSchema,
  resolveAttendanceActionError,
  scheduleFormSchema,
  changeScheduleInputSchema,
  setLeaveTypeActiveFormSchema,
  shiftFormSchema,
  siteFormSchema,
  updateLeaveTypeFormSchema,
  updateShiftInputSchema,
  updateSiteInputSchema,
} from "@/components/attendance/schemas";
import {
  attendancePolicyFormSchema,
  leavePolicyFormSchema,
} from "@/components/attendance/policy-settings";
import { PermissionError } from "@/lib/identity/authorize";
import { DomainError } from "@/lib/platform/errors";
import {
  ActionError,
  actionKeyForDomainCode,
  authActionClient,
  permissionActionClient,
} from "@/lib/safe-action";
import { timeToMinutes } from "./rules";
import { changeSchedule, createSchedule } from "./schedules";
import { archiveShift, createShift, updateShift } from "./shifts";
import { archiveSite, createSite, updateSite } from "./sites";
import { adjustLeaveBalance } from "./leave-balances";
import {
  setEmployeeLeaveQuotaOverride,
  setEmployeeWfhPolicy,
} from "./employee-policies";
import {
  createLeaveType,
  deactivateLeaveType,
  updateLeaveType,
} from "./leave-types";
import type { CreateLeaveTypeInput } from "./leave-schemas";
import {
  saveAttendancePolicySettings,
  saveLeavePolicySettings,
} from "./policy-settings";

const ATTENDANCE_PATH = "/attendance";

function rethrowActionError(error: unknown): never {
  if (error instanceof PermissionError) {
    throw new ActionError("errors.forbidden");
  }
  if (error instanceof DomainError) {
    const mapped = resolveAttendanceActionError(error.code);
    if (mapped !== "errors.unexpected") {
      throw new ActionError(mapped, error.fields);
    }
    throw new ActionError(actionKeyForDomainCode(error.code), error.fields);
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
        companyId: parsedInput.companyId,
        scopeType: parsedInput.scopeType,
        employeeId:
          parsedInput.scopeType === "EMPLOYEE" ? parsedInput.employeeId : null,
        orgUnitIds:
          parsedInput.scopeType === "ORG_UNIT"
            ? parsedInput.orgUnitIds
            : undefined,
        shiftId: parsedInput.shiftId,
        effectiveFrom: parsedInput.effectiveFrom,
        effectiveTo:
          parsedInput.effectiveTo.length > 0 ? parsedInput.effectiveTo : null,
        workDays: parsedInput.workDays,
      });
    } catch (error) {
      rethrowActionError(error);
    }
    revalidatePath(ATTENDANCE_PATH);
    return { ok: true };
  });

export const changeScheduleAction = permissionActionClient(
  "hris.attendance.schedule.manage",
)
  .inputSchema(changeScheduleInputSchema)
  .action(async ({ parsedInput, ctx }) => {
    try {
      await changeSchedule(ctx.actor, parsedInput.scheduleId, {
        scopeType: parsedInput.scopeType,
        employeeId:
          parsedInput.scopeType === "EMPLOYEE" ? parsedInput.employeeId : null,
        orgUnitIds:
          parsedInput.scopeType === "ORG_UNIT"
            ? parsedInput.orgUnitIds
            : undefined,
        shiftId: parsedInput.shiftId,
        effectiveFrom: parsedInput.effectiveFrom,
        effectiveTo:
          parsedInput.effectiveTo.length > 0 ? parsedInput.effectiveTo : null,
        workDays: parsedInput.workDays,
      });
    } catch (error) {
      rethrowActionError(error);
    }
    revalidatePath(ATTENDANCE_PATH);
    return { ok: true };
  });

function optionalNumber(value: string): number | null {
  const trimmed = value.trim();
  return trimmed === "" ? null : Number(trimmed);
}

function expiryPolicyFromValues(values: {
  expiryCarryForwardPct: string;
  expiryMonthDay: string;
  attachmentOverDays: string;
}) {
  const policy: Record<string, unknown> = {};
  if (values.expiryCarryForwardPct.trim() !== "") {
    policy.carryForwardPct = Number(values.expiryCarryForwardPct);
  }
  if (values.expiryMonthDay.trim() !== "") {
    policy.expiry = values.expiryMonthDay.trim();
  }
  if (values.attachmentOverDays.trim() !== "") {
    policy.attachmentRequiredOverDays = Number(values.attachmentOverDays);
  }
  return Object.keys(policy).length > 0 ? policy : null;
}

function leaveTypePayload(values: {
  code: string;
  name: string;
  unit: "DAY" | "HOUR";
  paid: boolean;
  accrualMethod: "ANNUAL_GRANT" | "MONTHLY" | "NONE";
  annualQuota: string;
  carryForwardCap: string;
  expiryCarryForwardPct: string;
  expiryMonthDay: string;
  attachmentOverDays: string;
  requiresAttachment: boolean;
  payrollImpact: boolean;
  eligibleEmploymentTypes: string[];
}) {
  return {
    code: values.code,
    name: values.name,
    unit: values.unit,
    paid: values.paid,
    accrualMethod: values.accrualMethod,
    annualQuota: optionalNumber(values.annualQuota),
    carryForwardCap: optionalNumber(values.carryForwardCap),
    expiryPolicy: expiryPolicyFromValues(
      values,
    ) as CreateLeaveTypeInput["expiryPolicy"],
    requiresAttachment: values.requiresAttachment,
    payrollImpact: values.payrollImpact,
    eligibleEmploymentTypes: values.eligibleEmploymentTypes,
  };
}

export const createLeaveTypeAction = permissionActionClient(
  "hris.leave.policy.manage",
)
  .inputSchema(leaveTypeFormSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { clientRequestId, ...values } = parsedInput;
    try {
      await createLeaveType(
        ctx.actor,
        { ...leaveTypePayload(values), active: true },
        {
          idempotencyKey: clientRequestId,
          scopeKey: "POST /api/v1/leave/types",
        },
      );
    } catch (error) {
      rethrowActionError(error);
    }
    revalidatePath("/leave/types");
    revalidatePath("/me/leave/new");
    return { ok: true };
  });

export const updateLeaveTypeAction = permissionActionClient(
  "hris.leave.policy.manage",
)
  .inputSchema(updateLeaveTypeFormSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { leaveTypeId, clientRequestId, ...values } = parsedInput;
    try {
      await updateLeaveType(ctx.actor, leaveTypeId, leaveTypePayload(values), {
        idempotencyKey: clientRequestId,
        scopeKey: `PATCH /api/v1/leave/types/${leaveTypeId}`,
      });
    } catch (error) {
      rethrowActionError(error);
    }
    revalidatePath("/leave/types");
    revalidatePath("/me/leave/new");
    return { ok: true };
  });

export const setLeaveTypeActiveAction = permissionActionClient(
  "hris.leave.policy.manage",
)
  .inputSchema(setLeaveTypeActiveFormSchema)
  .action(async ({ parsedInput, ctx }) => {
    try {
      if (parsedInput.active) {
        await updateLeaveType(
          ctx.actor,
          parsedInput.leaveTypeId,
          { active: true },
          {
            idempotencyKey: parsedInput.clientRequestId,
            scopeKey: `PATCH /api/v1/leave/types/${parsedInput.leaveTypeId}`,
          },
        );
      } else {
        await deactivateLeaveType(ctx.actor, parsedInput.leaveTypeId, {
          idempotencyKey: parsedInput.clientRequestId,
          scopeKey: `DELETE /api/v1/leave/types/${parsedInput.leaveTypeId}`,
        });
      }
    } catch (error) {
      rethrowActionError(error);
    }
    revalidatePath("/leave/types");
    revalidatePath("/me/leave/new");
    return { ok: true };
  });

export const adjustLeaveBalanceAction = permissionActionClient(
  "hris.leave.balance.adjust",
)
  .inputSchema(adjustLeaveBalanceFormSchema)
  .action(async ({ parsedInput, ctx }) => {
    try {
      await adjustLeaveBalance(
        ctx.actor,
        {
          employeeId: parsedInput.employeeId,
          leaveTypeId: parsedInput.leaveTypeId,
          periodYear: Number(parsedInput.periodYear),
          delta: parsedInput.delta,
          reason: parsedInput.reason,
        },
        {
          idempotencyKey: parsedInput.clientRequestId,
          scopeKey: "POST /api/v1/leave/adjustments",
        },
      );
    } catch (error) {
      rethrowActionError(error);
    }
    revalidatePath(`/people/${parsedInput.employeeId}`);
    revalidatePath("/me/leave");
    return { ok: true };
  });

export const updateAttendancePolicySettingsAction = authActionClient
  .inputSchema(attendancePolicyFormSchema)
  .action(async ({ parsedInput, ctx }) => {
    try {
      const result = await saveAttendancePolicySettings(ctx.actor, parsedInput);
      revalidatePath("/attendance/settings");
      return { ok: true, ...result };
    } catch (error) {
      rethrowActionError(error);
    }
  });

export const updateLeavePolicySettingsAction = authActionClient
  .inputSchema(leavePolicyFormSchema)
  .action(async ({ parsedInput, ctx }) => {
    try {
      const result = await saveLeavePolicySettings(ctx.actor, parsedInput);
      revalidatePath("/attendance/settings");
      return { ok: true, ...result };
    } catch (error) {
      rethrowActionError(error);
    }
  });

export const setEmployeeWfhPolicyAction = authActionClient
  .inputSchema(employeeWfhPolicyFormSchema)
  .action(async ({ parsedInput, ctx }) => {
    try {
      await setEmployeeWfhPolicy(ctx.actor, {
        employeeId: parsedInput.employeeId,
        effectiveFrom: parsedInput.effectiveFrom,
        wfhEnabled:
          parsedInput.wfhEnabled === "INHERIT"
            ? null
            : parsedInput.wfhEnabled === "ALLOWED",
        quotaPeriod:
          parsedInput.quotaPeriod === "INHERIT"
            ? null
            : parsedInput.quotaPeriod,
        quotaDays:
          parsedInput.quotaDays.trim() === ""
            ? null
            : Number(parsedInput.quotaDays),
        reason: parsedInput.reason,
      });
    } catch (error) {
      rethrowActionError(error);
    }
    revalidatePath(`/people/${parsedInput.employeeId}`);
    revalidatePath("/attendance/settings");
    return { ok: true };
  });

export const setEmployeeLeaveQuotaOverrideAction = authActionClient
  .inputSchema(employeeLeaveQuotaFormSchema)
  .action(async ({ parsedInput, ctx }) => {
    try {
      const expectedVersion =
        parsedInput.expectedVersion && parsedInput.expectedVersion.trim() !== ""
          ? Number(parsedInput.expectedVersion)
          : undefined;
      await setEmployeeLeaveQuotaOverride(ctx.actor, {
        employeeId: parsedInput.employeeId,
        leaveTypeId: parsedInput.leaveTypeId,
        periodYear: Number(parsedInput.periodYear),
        annualQuota: Number(parsedInput.annualQuota),
        reason: parsedInput.reason,
        expectedVersion,
      });
    } catch (error) {
      rethrowActionError(error);
    }
    revalidatePath(`/people/${parsedInput.employeeId}`);
    revalidatePath("/me/leave");
    revalidatePath("/me/leave/balances");
    revalidatePath("/leave/types");
    return { ok: true };
  });
