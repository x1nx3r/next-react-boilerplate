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

const scheduleScopeTypeSchema = z.enum(["EMPLOYEE", "ORG_UNIT", "COMPANY"], {
  message: "attendance.field.invalidScope",
});

const scheduleFieldsSchema = z.object({
  companyId: requiredId,
  scopeType: scheduleScopeTypeSchema,
  employeeId: z.string().trim().optional(),
  orgUnitIds: z.array(requiredId).optional(),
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
});

function validateSchedulePeriod(
  values: {
    scopeType: "EMPLOYEE" | "ORG_UNIT" | "COMPANY";
    employeeId?: string;
    orgUnitIds?: string[];
    effectiveFrom: string;
    effectiveTo: string;
  },
  ctx: z.RefinementCtx,
) {
  if (values.effectiveTo !== "" && values.effectiveTo < values.effectiveFrom) {
    ctx.addIssue({
      code: "custom",
      path: ["effectiveTo"],
      message: "attendance.field.effectivePeriod",
    });
  }
  if (values.scopeType === "EMPLOYEE" && !values.employeeId?.trim()) {
    ctx.addIssue({
      code: "custom",
      path: ["employeeId"],
      message: "attendance.field.scopeTargetRequired",
    });
  }
  if (
    values.scopeType === "ORG_UNIT" &&
    (values.orgUnitIds?.length ?? 0) === 0
  ) {
    ctx.addIssue({
      code: "custom",
      path: ["orgUnitIds"],
      message: "attendance.field.orgUnitsRequired",
    });
  }
}

export const scheduleFormSchema = scheduleFieldsSchema.superRefine(
  validateSchedulePeriod,
);
export type ScheduleFormValues = z.infer<typeof scheduleFormSchema>;
export const changeScheduleInputSchema = scheduleFieldsSchema
  .extend({ scheduleId: requiredId })
  .superRefine(validateSchedulePeriod);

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
  "NON_WORKING_DAY",
  "GEOFENCE_NOT_CONFIGURED",
  "OUTSIDE_GEOFENCE",
  "NO_OPEN_CHECK_IN",
  "WFH_NOT_ELIGIBLE",
  "WFH_QUOTA_EXCEEDED",
  "CAMERA_PERMISSION_REQUIRED",
  "CORRECTION_WINDOW_EXPIRED",
  "CORRECTION_ALREADY_EXISTS",
  "CORRECTION_PHOTO_REQUIRED",
  "CORRECTION_PHOTO_INVALID",
  "CORRECTION_PHOTO_TOO_LARGE",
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
  correctionType: z.enum(["MISSING", "WRONG_TIME"], {
    error: "validation.invalid",
  }),
  missingType: z.enum(["MISSING_IN", "MISSING_OUT"], {
    error: "validation.invalid",
  }),
  targetPunch: z.enum(["CLOCK_IN", "CLOCK_OUT"], {
    error: "validation.invalid",
  }),
  time: z
    .string()
    .trim()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "validation.invalid"),
  reason: requiredText(2000),
});
export type CorrectionFormValues = z.infer<typeof correctionFormSchema>;

export const createCorrectionActionSchema = z.object({
  workDate: dateOnly,
  correctionType: z.enum(["MISSING_IN", "MISSING_OUT", "WRONG_TIME"], {
    error: "validation.invalid",
  }),
  proposedTime: z.string().trim().min(1, "validation.required"),
  reason: requiredText(2000),
  attachmentDocumentId: requiredId,
  correctsEventId: requiredId.nullable().optional(),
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

export const LEAVE_TYPE_UNITS = ["DAY", "HOUR"] as const;
export type LeaveTypeUnitFormValue = (typeof LEAVE_TYPE_UNITS)[number];

export const LEAVE_TYPE_ACCRUAL_METHODS = [
  "ANNUAL_GRANT",
  "MONTHLY",
  "NONE",
] as const;
export type LeaveTypeAccrualMethodFormValue =
  (typeof LEAVE_TYPE_ACCRUAL_METHODS)[number];

const optionalDecimal = z
  .string()
  .trim()
  .refine(
    (value) => value === "" || /^\d+(\.\d{1,2})?$/.test(value),
    "attendance.leaveTypes.validation.invalidNumber",
  );
const optionalLeavePercent = z
  .string()
  .trim()
  .refine(
    (value) =>
      value === "" ||
      (/^\d+(\.\d{1,2})?$/.test(value) &&
        Number(value) >= 0 &&
        Number(value) <= 100),
    "attendance.leaveTypes.validation.invalidPercent",
  );
const optionalMonthDay = z
  .string()
  .trim()
  .refine((value) => {
    if (value === "") return true;
    const match = /^(\d{2})-(\d{2})$/.exec(value);
    if (!match) return false;
    const month = Number(match[1]);
    const day = Number(match[2]);
    if (month < 1 || month > 12) return false;
    return day >= 1 && day <= new Date(Date.UTC(2024, month, 0)).getUTCDate();
  }, "attendance.leaveTypes.validation.invalidMonthDay");
const optionalNonNegativeInteger = z
  .string()
  .trim()
  .refine(
    (value) => value === "" || /^\d+$/.test(value),
    "attendance.leaveTypes.validation.invalidDays",
  );

const leaveTypeFormShape = {
  code: z
    .string()
    .trim()
    .min(1, "validation.required")
    .max(64, "validation.maxLength")
    .transform((value) => value.toUpperCase())
    .refine((value) => /^[A-Z0-9][A-Z0-9_-]*$/.test(value), {
      message: "validation.invalidCode",
    }),
  name: requiredText(200),
  unit: z.enum(LEAVE_TYPE_UNITS, {
    message: "validation.invalidStatus",
  }),
  paid: z.boolean(),
  accrualMethod: z.enum(LEAVE_TYPE_ACCRUAL_METHODS, {
    message: "validation.invalidStatus",
  }),
  annualQuota: optionalDecimal,
  carryForwardCap: optionalDecimal,
  expiryCarryForwardPct: optionalLeavePercent,
  expiryMonthDay: optionalMonthDay,
  attachmentOverDays: optionalNonNegativeInteger,
  requiresAttachment: z.boolean(),
  payrollImpact: z.boolean(),
  eligibleEmploymentTypes: z
    .array(z.string().trim().min(1, "validation.required").max(64))
    .max(50),
  clientRequestId: requestIdSchema,
};

function validateLeaveTypeForm(
  values: {
    accrualMethod: LeaveTypeAccrualMethodFormValue;
    annualQuota: string;
    expiryMonthDay: string;
    attachmentOverDays: string;
    requiresAttachment: boolean;
  },
  ctx: z.RefinementCtx,
) {
  if (
    values.accrualMethod !== "NONE" &&
    (values.annualQuota.trim() === "" || Number(values.annualQuota) <= 0)
  ) {
    ctx.addIssue({
      code: "custom",
      path: ["annualQuota"],
      message: "attendance.leaveTypes.validation.quotaRequired",
    });
  }
}

export const leaveTypeFormSchema = z
  .object(leaveTypeFormShape)
  .superRefine(validateLeaveTypeForm);
export type LeaveTypeFormValues = z.infer<typeof leaveTypeFormSchema>;

export const updateLeaveTypeFormSchema = z
  .object({ leaveTypeId: requiredId, ...leaveTypeFormShape })
  .superRefine(validateLeaveTypeForm);

export const setLeaveTypeActiveFormSchema = z.object({
  leaveTypeId: requiredId,
  active: z.boolean(),
  clientRequestId: requestIdSchema,
});

export const adjustLeaveBalanceFormSchema = z.object({
  employeeId: requiredId,
  leaveTypeId: requiredId,
  periodYear: z
    .string()
    .trim()
    .refine(
      (value) =>
        /^\d{4}$/.test(value) && Number(value) >= 2000 && Number(value) <= 2100,
      "attendance.leaveBalance.validation.invalidYear",
    ),
  delta: z
    .string()
    .trim()
    .refine(
      (value) => /^-?\d+(\.\d{1,2})?$/.test(value) && Number(value) !== 0,
      "attendance.leaveBalance.validation.invalidDelta",
    ),
  reason: requiredText(500),
  clientRequestId: requestIdSchema,
});
export type AdjustLeaveBalanceFormValues = z.infer<
  typeof adjustLeaveBalanceFormSchema
>;

export const employeeWfhPolicyFormSchema = z
  .object({
    employeeId: requiredId,
    effectiveFrom: dateOnly,
    wfhEnabled: z.enum(["INHERIT", "ALLOWED", "NOT_ALLOWED"], {
      message: "validation.invalid",
    }),
    quotaPeriod: z.enum(["INHERIT", "MONTHLY", "WEEKLY"], {
      message: "validation.invalid",
    }),
    quotaDays: z
      .string()
      .trim()
      .refine(
        (value) => value === "" || /^\d+$/.test(value),
        "attendance.employeePolicy.validation.invalidQuotaDays",
      )
      .refine(
        (value) => value === "" || (Number(value) >= 0 && Number(value) <= 31),
        "attendance.employeePolicy.validation.invalidQuotaDays",
      ),
    reason: requiredText(500),
  })
  .superRefine((values, ctx) => {
    if (
      values.wfhEnabled === "INHERIT" &&
      values.quotaPeriod === "INHERIT" &&
      values.quotaDays.trim() === ""
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["wfhEnabled"],
        message: "attendance.employeePolicy.validation.overrideRequired",
      });
    }
    if (
      values.quotaPeriod === "WEEKLY" &&
      values.quotaDays.trim() !== "" &&
      Number(values.quotaDays) > 7
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["quotaDays"],
        message: "attendance.employeePolicy.validation.invalidQuotaDays",
      });
    }
  });
export type EmployeeWfhPolicyFormValues = z.infer<
  typeof employeeWfhPolicyFormSchema
>;

export const employeeLeaveQuotaFormSchema = z.object({
  employeeId: requiredId,
  leaveTypeId: requiredId,
  periodYear: z
    .string()
    .trim()
    .refine(
      (value) =>
        /^\d{4}$/.test(value) && Number(value) >= 2000 && Number(value) <= 2100,
      "attendance.leaveBalance.validation.invalidYear",
    ),
  annualQuota: z
    .string()
    .trim()
    .refine(
      (value) =>
        /^\d+(\.\d{1,2})?$/.test(value) &&
        Number(value) >= 0 &&
        Number(value) <= 366,
      "attendance.employeePolicy.validation.invalidQuota",
    ),
  reason: requiredText(500),
  expectedVersion: z.string().trim().optional(),
});
export type EmployeeLeaveQuotaFormValues = z.infer<
  typeof employeeLeaveQuotaFormSchema
>;
