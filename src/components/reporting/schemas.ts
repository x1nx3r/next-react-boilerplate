import { z } from "zod";
const REPORT_FORMAT_VALUES = ["XLSX", "HTML"] as const;
const SAVED_VIEW_VISIBILITY_VALUES = ["PRIVATE", "SHARED"] as const;
const PROTOTYPE_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const clientRequestId = z
  .string()
  .trim()
  .min(1, "validation.required")
  .max(128, "validation.maxLength");
const requiredText = (max: number) =>
  z
    .string()
    .trim()
    .min(1, "validation.required")
    .max(max, "validation.maxLength");
const scalarFilterValue = z.union([
  z.string().trim().max(500, "validation.maxLength"),
  z.number().finite("validation.number"),
  z.boolean(),
]);
const filterRecordSchema = z
  .unknown()
  .superRefine((value, ctx) => {
    if (value === undefined || value === null) return;
    if (typeof value !== "object" || Array.isArray(value)) {
      ctx.addIssue({
        code: "custom",
        message: "validation.invalid",
      });
      return;
    }
    for (const key of Object.keys(value as Record<string, unknown>)) {
      if (PROTOTYPE_KEYS.has(key)) {
        ctx.addIssue({
          code: "custom",
          path: [key],
          message: "validation.invalid",
        });
      }
    }
  })
  .pipe(
    z.record(
      z.string().trim().max(120, "validation.maxLength"),
      scalarFilterValue,
    ),
  )
  .default({});
export const savedViewFormSchema = z.object({
  name: requiredText(120),
  visibility: z.enum(SAVED_VIEW_VISIBILITY_VALUES),
});
export type SavedViewFormValues = z.infer<typeof savedViewFormSchema>;
export function savedViewFormSchemaFor(canShare: boolean) {
  return savedViewFormSchema.superRefine((values, ctx) => {
    if (values.visibility === "SHARED" && !canShare) {
      ctx.addIssue({
        code: "custom",
        path: ["visibility"],
        message: "validation.invalid",
      });
    }
  });
}
export const exportRequestFormSchema = z.object({
  reportKey: requiredText(120),
  format: z.enum(REPORT_FORMAT_VALUES),
});
export type ExportRequestFormValues = z.infer<typeof exportRequestFormSchema>;
export function reportFiltersFormSchema(allowedKeys: readonly string[]) {
  const shape: Record<string, z.ZodOptional<z.ZodString>> = {};
  for (const key of allowedKeys) {
    if (PROTOTYPE_KEYS.has(key)) continue;
    shape[key] = z.string().trim().max(500, "validation.maxLength").optional();
  }
  return z.object(shape);
}
export const createSavedViewActionSchema = z.object({
  reportKey: requiredText(120),
  name: requiredText(120),
  visibility: z.enum(SAVED_VIEW_VISIBILITY_VALUES),
  filters: filterRecordSchema,
  client_request_id: clientRequestId,
});
export const updateSavedViewActionSchema = z.object({
  reportKey: requiredText(120),
  viewId: requiredText(64),
  name: requiredText(120),
  visibility: z.enum(SAVED_VIEW_VISIBILITY_VALUES),
  client_request_id: clientRequestId,
});
export const deleteSavedViewActionSchema = z.object({
  reportKey: requiredText(120),
  viewId: requiredText(64),
  client_request_id: clientRequestId,
});
export const requestExportActionSchema = z.object({
  reportKey: requiredText(120),
  format: z.enum(REPORT_FORMAT_VALUES),
  filters: filterRecordSchema,
  client_request_id: clientRequestId,
});
export const createExportDownloadTokenActionSchema = z.object({
  exportJobId: requiredText(64),
  client_request_id: clientRequestId,
});
