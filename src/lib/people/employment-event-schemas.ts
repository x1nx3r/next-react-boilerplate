import { z } from "zod";
import {
  CREATE_EMPLOYMENT_EVENT_TYPES,
  EMPLOYMENT_STATUS_VALUES,
} from "@/lib/people/employment-event-policy";

const dateInput = z.union([z.string(), z.date()], {
  error: "validation.date",
});
const nullableDateInput = dateInput.nullable().optional();
const optionalId = z
  .string()
  .trim()
  .min(1, "validation.required")
  .nullable()
  .optional();

const baseFields = {
  effectiveDate: dateInput,
  reason: z
    .string()
    .trim()
    .min(1, "validation.required")
    .max(1000, "validation.max"),
  documentId: z
    .string()
    .trim()
    .max(256, "validation.max")
    .nullable()
    .optional(),
  positionId: optionalId,
  orgUnitId: optionalId,
  managerEmployeeId: optionalId,
  companyId: optionalId,
  employmentTypeId: optionalId,
  status: z
    .enum(EMPLOYMENT_STATUS_VALUES, {
      error: "validation.invalidStatus",
    })
    .optional(),
  note: z.string().max(1000, "validation.max").nullable().optional(),
  contractEndDate: nullableDateInput,
  endDate: nullableDateInput,
  probationEndDate: nullableDateInput,
  contractMetadata: z.json().nullable().optional(),
};

function hasValue(value: unknown): boolean {
  return value !== undefined;
}

function requireField(
  value: string | null | undefined,
  field: string,
  ctx: z.RefinementCtx,
): void {
  if (typeof value !== "string" || value.trim().length === 0) {
    ctx.addIssue({
      code: "custom",
      path: [field],
      message: "validation.required",
    });
  }
}

export const createEmploymentEventSchema = z
  .strictObject({
    eventType: z.enum(CREATE_EMPLOYMENT_EVENT_TYPES, {
      error: "validation.invalidValue",
    }),
    ...baseFields,
  })
  .superRefine((value, ctx) => {
    switch (value.eventType) {
      case "PROMOTION":
        requireField(value.positionId, "positionId", ctx);
        break;
      case "TRANSFER":
        requireField(value.orgUnitId, "orgUnitId", ctx);
        break;
      case "MANAGER_CHANGE":
        requireField(value.managerEmployeeId, "managerEmployeeId", ctx);
        break;
      case "COMPANY_CHANGE":
        requireField(value.companyId, "companyId", ctx);
        requireField(value.orgUnitId, "orgUnitId", ctx);
        requireField(value.positionId, "positionId", ctx);
        break;
      case "CONTRACT_CHANGE":
        if (
          !hasValue(value.contractEndDate) &&
          !hasValue(value.endDate) &&
          !hasValue(value.probationEndDate) &&
          !hasValue(value.contractMetadata)
        ) {
          ctx.addIssue({
            code: "custom",
            path: ["contractEndDate"],
            message: "validation.required",
          });
        }
        break;
      case "STATUS_CHANGE":
        if (value.status === undefined) {
          ctx.addIssue({
            code: "custom",
            path: ["status"],
            message: "validation.required",
          });
        }
        break;
      case "RESIGNATION":
        if (
          value.status !== undefined &&
          value.status !== "NOTICE_PERIOD" &&
          value.status !== "TERMINATED"
        ) {
          ctx.addIssue({
            code: "custom",
            path: ["status"],
            message: "validation.invalidStatus",
          });
        }
        break;
      default:
        break;
    }
  });

export const cancelEmploymentEventSchema = z.strictObject({
  reason: z.string().trim().max(1000, "validation.max").nullable().optional(),
});

export type CreateEmploymentEventInput = z.input<
  typeof createEmploymentEventSchema
>;
export type CreateEmploymentEventParsed = z.output<
  typeof createEmploymentEventSchema
>;
export type CancelEmploymentEventInput = z.input<
  typeof cancelEmploymentEventSchema
>;
export type CancelEmploymentEventParsed = z.output<
  typeof cancelEmploymentEventSchema
>;
