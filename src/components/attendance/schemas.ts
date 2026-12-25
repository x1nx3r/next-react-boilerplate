import { z } from "zod";
import { shiftWindowErrors, timeToMinutes } from "@/lib/attendance/rules";
import { sharedActionErrorKey } from "@/lib/platform/error-message-keys";

const requiredId = z.string().trim().min(1, "validation.required");
const nullableId = requiredId.nullable();
const requiredText = (max: number) =>
  z
    .string()
    .trim()
    .min(1, "validation.required")
    .max(max, "validation.maxLength");
const nullableCoordinate = (min: number, max: number, message: string) =>
  z.number({ error: message }).min(min, message).max(max, message).nullable();
const nonNegativeInt = z
  .number({ error: "attendance.field.invalidNumber" })
  .int("attendance.field.invalidNumber")
  .min(0, "attendance.field.invalidNumber");
const dateOnly = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "attendance.field.invalidDate");

export const siteFormSchema = z
  .object({
    companyId: requiredId,
    name: requiredText(200),
    address: z.string().trim().max(500, "validation.maxLength"),
    timezone: requiredText(100),
    latitude: nullableCoordinate(
      -90,
      90,
      "attendance.field.invalidCoordinates",
    ),
    longitude: nullableCoordinate(
      -180,
      180,
      "attendance.field.invalidCoordinates",
    ),
    radiusM: z
      .number({ error: "attendance.field.invalidRadius" })
      .int("attendance.field.invalidRadius")
      .positive("attendance.field.invalidRadius"),
    active: z.boolean(),
  })
  .superRefine((values, ctx) => {
    const hasLat = values.latitude !== null;
    const hasLng = values.longitude !== null;
    if (hasLat !== hasLng) {
      ctx.addIssue({
        code: "custom",
        path: ["latitude"],
        message: "attendance.field.invalidCoordinates",
      });
      ctx.addIssue({
        code: "custom",
        path: ["longitude"],
        message: "attendance.field.invalidCoordinates",
      });
    }
  });
export type SiteFormValues = z.infer<typeof siteFormSchema>;

export const updateSiteInputSchema = siteFormSchema.extend({
  siteId: requiredId,
});
export const archiveSiteInputSchema = z.object({ siteId: requiredId });

export const shiftFormSchema = z
  .object({
    code: requiredText(64),
    name: requiredText(200),
    companyId: nullableId,
    startTime: z
      .string()
      .trim()
      .refine((value) => timeToMinutes(value) !== null, {
        message: "attendance.field.invalidTime",
      }),
    endTime: z
      .string()
      .trim()
      .refine((value) => timeToMinutes(value) !== null, {
        message: "attendance.field.invalidTime",
      }),
    crossesMidnight: z.boolean(),
    breakMinutes: nonNegativeInt,
    lateToleranceMinutes: nonNegativeInt,
    active: z.boolean(),
  })
  .superRefine((values, ctx) => {
    const start = timeToMinutes(values.startTime);
    const end = timeToMinutes(values.endTime);
    if (start === null || end === null) return;
    const errors = shiftWindowErrors(start, end, values.crossesMidnight);
    if (errors.endMinute) {
      ctx.addIssue({
        code: "custom",
        path: ["endTime"],
        message: "attendance.field.invalidTimeWindow",
      });
    }
    if (errors.crossesMidnight) {
      ctx.addIssue({
        code: "custom",
        path: ["crossesMidnight"],
        message: "attendance.field.invalidCrossMidnight",
      });
    }
  });
export type ShiftFormValues = z.infer<typeof shiftFormSchema>;

export const updateShiftInputSchema = shiftFormSchema.extend({
  shiftId: requiredId,
});
export const archiveShiftInputSchema = z.object({ shiftId: requiredId });

const scheduleFieldsSchema = z.object({
  employeeId: requiredId,
  shiftId: nullableId,
  effectiveFrom: dateOnly,
  effectiveTo: z
    .string()
    .trim()
    .refine((value) => value === "" || /^\d{4}-\d{2}-\d{2}$/.test(value), {
      message: "attendance.field.invalidDate",
    }),
  workDays: z
    .array(z.number().int().min(1).max(7))
    .min(1, "attendance.field.workDaysRequired"),
  active: z.boolean(),
});

function validateSchedulePeriod(
  values: { effectiveFrom: string; effectiveTo: string },
  ctx: z.RefinementCtx,
) {
  if (values.effectiveTo !== "" && values.effectiveTo < values.effectiveFrom) {
    ctx.addIssue({
      code: "custom",
      path: ["effectiveTo"],
      message: "attendance.field.effectivePeriod",
    });
  }
}

export const scheduleFormSchema = scheduleFieldsSchema.superRefine(
  validateSchedulePeriod,
);
export type ScheduleFormValues = z.infer<typeof scheduleFormSchema>;
export const updateScheduleInputSchema = scheduleFieldsSchema
  .omit({ employeeId: true })
  .extend({ scheduleId: requiredId })
  .superRefine(validateSchedulePeriod);
export const archiveScheduleInputSchema = z.object({
  scheduleId: requiredId,
});

const ATTENDANCE_ERROR_CODES: readonly string[] = [
  "SITE_IN_USE",
  "SHIFT_IN_USE",
  "SCHEDULE_OVERLAP",
  "SHIFT_CODE_CONFLICT",
  "VALIDATION_FAILED",
  "NOT_FOUND",
  "UNAUTHORIZED",
  "FORBIDDEN_SCOPE",
  "TENANT_SCOPE_VIOLATION",
  "CONFLICT_STATE",
  "IDEMPOTENCY_CONFLICT",
  "EMPLOYMENT_INACTIVE",
  "GEOFENCE_NOT_CONFIGURED",
  "OUTSIDE_GEOFENCE",
  "NO_OPEN_CHECK_IN",
  "WFH_NOT_ELIGIBLE",
  "WFH_QUOTA_EXCEEDED",
  "CAMERA_PERMISSION_REQUIRED",
  "CORRECTION_WINDOW_EXPIRED",
  "CORRECTION_ALREADY_EXISTS",
  "BATCH_LIMIT_EXCEEDED",
  "SELF_APPROVAL_FORBIDDEN",
  "COMMENT_REQUIRED",
  "REASON_REQUIRED",
  "RANGE_TOO_LARGE",
  "INSUFFICIENT_LEAVE_BALANCE",
  "LEAVE_OVERLAP",
  "OVERRIDE_FORBIDDEN",
  "ATTACHMENT_REQUIRED",
  "LEAVE_TYPE_INACTIVE",
  "LEAVE_TYPE_NOT_ELIGIBLE",
  "NO_WORKING_DAYS",
  "BACKDATING_NOT_ALLOWED",
  "DUPLICATE_LEAVE_TYPE",
  "DOCUMENT_TYPE_NOT_ALLOWED",
];

export function resolveAttendanceActionError(
  code: string | null | undefined,
): string {
  if (!code) return "errors.unexpected";
  if (code.startsWith("errors.") || code.startsWith("attendance.")) {
    return code;
  }
  const shared = sharedActionErrorKey(code);
  if (shared) return shared;
  if (ATTENDANCE_ERROR_CODES.includes(code)) {
    return `attendance.errors.${code}`;
  }
  return "errors.unexpected";
}
const requestIdSchema = z.string().trim().min(1).max(128);

export const correctionFormSchema = z.object({
  workDate: dateOnly,
  correctionType: z.enum(["MISSING_IN", "MISSING_OUT", "WRONG_TIME"], {
    error: "validation.invalid",
  }),
  proposedTime: z.string().trim().min(1, "validation.required"),
  reason: requiredText(2000),
});
export type CorrectionFormValues = z.infer<typeof correctionFormSchema>;

export const createCorrectionActionSchema = correctionFormSchema.extend({
  clientRequestId: requestIdSchema.optional(),
});

export const leaveRequestFormSchema = z
  .object({
    leaveTypeId: requiredId,
    startDate: dateOnly,
    endDate: dateOnly,
    reason: requiredText(1000),
    halfDay: z.boolean().optional(),
    hours: z
      .string()
      .trim()
      .refine(
        (value) =>
          value === "" ||
          (Number.isFinite(Number(value)) &&
            Number(value) > 0 &&
            Number(value) <= 24),
        "attendance.field.invalidHours",
      )
      .optional(),
  })
  .superRefine((values, ctx) => {
    if (values.endDate < values.startDate) {
      ctx.addIssue({
        code: "custom",
        path: ["endDate"],
        message: "validation.dateRange",
      });
    }
  });
export type LeaveRequestFormValues = z.infer<typeof leaveRequestFormSchema>;

export const submitLeaveActionSchema = z.object({
  leaveTypeId: requiredId,
  startDate: dateOnly,
  endDate: dateOnly,
  reason: requiredText(1000),
  halfDay: z.boolean().optional(),
  hours: z.number().positive().max(24).optional(),
  overrideReason: z.string().trim().max(1000).optional(),
  attachmentDocumentId: requiredId.nullable().optional(),
  clientRequestId: requestIdSchema.optional(),
});

export const cancelLeaveActionSchema = z.object({
  requestId: requiredId,
  reason: z.string().trim().max(1000).optional(),
  clientRequestId: requestIdSchema.optional(),
});

export const decideLeaveActionSchema = z.object({
  requestId: requiredId,
  action: z.enum(["APPROVE", "REJECT", "RETURN"], {
    error: "validation.invalidStatus",
  }),
  comment: z.string().trim().max(2000).optional(),
  clientRequestId: requestIdSchema.optional(),
});

export const decideCorrectionActionSchema = z.object({
  correctionId: requiredId,
  action: z.enum(["APPROVE", "REJECT", "RETURN"], {
    error: "validation.invalidStatus",
  }),
  comment: z.string().trim().max(2000).optional(),
  clientRequestId: requestIdSchema.optional(),
});
