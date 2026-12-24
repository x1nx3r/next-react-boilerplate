import { z } from "zod";
import { isCalendarDateString } from "@/lib/attendance/leave-request-policy";

const calendarDateString = z
  .string()
  .trim()
  .refine(isCalendarDateString, { message: "validation.invalidDate" });

const optionalId = z.string().trim().min(1, "validation.required").max(64);

export const createLeaveRequestSchema = z.strictObject({
  leaveTypeId: optionalId,
  startDate: calendarDateString,
  endDate: calendarDateString,
  reason: z
    .string()
    .trim()
    .min(1, "validation.required")
    .max(1000, "validation.max"),
  attachmentDocumentId: z.union([optionalId, z.null()]).optional(),
  employeeId: optionalId.optional(),
  overrideReason: z.string().max(1000, "validation.max").optional(),
  halfDay: z.boolean().optional(),
  hours: z
    .union([z.number(), z.string()])
    .transform((value) =>
      typeof value === "string" ? Number(value.trim()) : value,
    )
    .refine((value) => Number.isFinite(value), {
      message: "validation.number",
    })
    .refine((value) => Math.abs(Math.round(value * 100) - value * 100) < 1e-6, {
      message: "validation.maxTwoDecimals",
    })
    .refine((value) => value > 0, { message: "validation.positive" })
    .refine((value) => value <= 24, { message: "validation.max" })
    .optional(),
});

export const decideLeaveRequestSchema = z.strictObject({
  action: z.enum(["APPROVE", "REJECT", "RETURN"], {
    message: "validation.invalidStatus",
  }),
  comment: z.string().max(2000, "validation.max").optional(),
  taskId: optionalId.optional(),
});

export const cancelLeaveRequestSchema = z.strictObject({
  reason: z.string().max(1000, "validation.max").optional(),
});

export type CreateLeaveRequestInput = z.input<typeof createLeaveRequestSchema>;
export type DecideLeaveRequestInput = z.input<typeof decideLeaveRequestSchema>;
export type CancelLeaveRequestInput = z.input<typeof cancelLeaveRequestSchema>;
export type CreateLeaveRequestParsed = z.output<
  typeof createLeaveRequestSchema
>;

export function leaveRequestValidationFields(
  issues: ReadonlyArray<{ path: PropertyKey[]; message: string }>,
  fallbackKey: string,
): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const issue of issues) {
    const key =
      issue.path.length > 0
        ? issue.path.map((part) => String(part)).join(".")
        : fallbackKey;
    if (Object.prototype.hasOwnProperty.call(fields, key)) continue;
    Object.defineProperty(fields, key, {
      value: issue.message.startsWith("validation.")
        ? issue.message
        : "validation.invalid",
      enumerable: true,
      configurable: true,
      writable: true,
    });
  }
  return fields;
}
