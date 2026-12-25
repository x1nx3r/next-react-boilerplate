"use server";
import { revalidatePath } from "next/cache";
import { PermissionError } from "@/lib/identity/authorize";
import { DomainError } from "@/lib/platform/errors";
import { sharedActionErrorKey } from "@/lib/platform/error-message-keys";
import {
  ActionError,
  authActionClient,
  permissionActionClient,
} from "@/lib/safe-action";
import {
  createExportDownloadToken,
  requestExport,
} from "@/lib/reporting/export";
import { runReportingMutation } from "@/lib/reporting/mutation";
import {
  createSavedView,
  deleteSavedView,
  updateSavedView,
} from "@/lib/reporting/saved-views";
import {
  createExportDownloadTokenActionSchema,
  createSavedViewActionSchema,
  deleteSavedViewActionSchema,
  requestExportActionSchema,
  updateSavedViewActionSchema,
} from "@/components/reporting/schemas";
const KNOWN_ACTION_ERROR_CODES = new Set([
  "VALIDATION_FAILED",
  "NOT_FOUND",
  "CONFLICT_STATE",
  "IDEMPOTENCY_CONFLICT",
  "REPORT_NOT_FOUND",
  "FILTER_NOT_ALLOWED",
  "RANGE_TOO_LARGE",
  "REPORT_VIEW_CONFLICT",
  "EXPORT_FORMAT_UNSUPPORTED",
  "EXPORT_NOT_READY",
  "URL_EXPIRED",
]);
function rethrowActionError(error: unknown): never {
  if (error instanceof PermissionError) {
    throw new ActionError("errors.forbidden");
  }
  if (error instanceof ActionError) throw error;
  if (error instanceof DomainError) {
    const shared = sharedActionErrorKey(error.code);
    if (shared) throw new ActionError(shared, error.fields);
    if (KNOWN_ACTION_ERROR_CODES.has(error.code)) {
      throw new ActionError(`errors.${error.code}`, error.fields);
    }
    throw new ActionError("errors.unexpected", error.fields);
  }
  throw new ActionError("errors.unexpected");
}
export const requestExportAction = permissionActionClient("hris.report.export")
  .inputSchema(requestExportActionSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { client_request_id, ...payload } = parsedInput;
    try {
      const job = await requestExport(
        ctx.actor,
        {
          reportKey: payload.reportKey,
          format: payload.format,
          filters: payload.filters,
          clientRequestId: client_request_id,
        },
        {
          idempotencyKey: client_request_id,
          scopeKey: `POST /api/v1/reports/${payload.reportKey}/export`,
          requestBody: payload,
        },
      );
      revalidatePath("/exports");
      revalidatePath(`/reports/${payload.reportKey}`);
      return { ok: true, jobId: job.id };
    } catch (error) {
      rethrowActionError(error);
    }
  });
export const createSavedViewAction = permissionActionClient("hris.report.view")
  .inputSchema(createSavedViewActionSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { client_request_id, ...payload } = parsedInput;
    try {
      const created = await createSavedView(
        ctx.actor,
        {
          reportKey: payload.reportKey,
          name: payload.name,
          filters: payload.filters,
          visibility: payload.visibility,
        },
        {
          idempotencyKey: client_request_id,
          scopeKey: `POST /api/v1/reports/${payload.reportKey}/views`,
          requestBody: payload,
        },
      );
      revalidatePath(`/reports/${payload.reportKey}`);
      return { ok: true, viewId: created.id };
    } catch (error) {
      rethrowActionError(error);
    }
  });
export const updateSavedViewAction = permissionActionClient("hris.report.view")
  .inputSchema(updateSavedViewActionSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { client_request_id, reportKey, viewId, ...payload } = parsedInput;
    try {
      await updateSavedView(ctx.actor, viewId, payload, {
        idempotencyKey: client_request_id,
        scopeKey: `PATCH /api/v1/reports/${reportKey}/views/${viewId}`,
        requestBody: payload,
      });
      revalidatePath(`/reports/${reportKey}`);
      return { ok: true };
    } catch (error) {
      rethrowActionError(error);
    }
  });
export const deleteSavedViewAction = permissionActionClient("hris.report.view")
  .inputSchema(deleteSavedViewActionSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { client_request_id, reportKey, viewId } = parsedInput;
    try {
      await deleteSavedView(ctx.actor, viewId, {
        idempotencyKey: client_request_id,
        scopeKey: `DELETE /api/v1/reports/${reportKey}/views/${viewId}`,
        requestBody: {},
      });
      revalidatePath(`/reports/${reportKey}`);
      return { ok: true };
    } catch (error) {
      rethrowActionError(error);
    }
  });
export const createExportDownloadTokenAction = authActionClient
  .inputSchema(createExportDownloadTokenActionSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { exportJobId, client_request_id } = parsedInput;
    try {
      const issued = await runReportingMutation(
        {
          tenantId: ctx.actor.tenantId,
          userId: ctx.actor.userId,
          requestId: ctx.actor.requestId,
        },
        `POST /api/v1/exports/${exportJobId}/download-token`,
        { id: exportJobId },
        {
          idempotencyKey: client_request_id,
          scopeKey: `POST /api/v1/exports/${exportJobId}/download-token`,
          requestBody: {},
        },
        (tx) => createExportDownloadToken(ctx.actor, exportJobId, { tx }),
      );
      return { ok: true, url: issued.url, expiresAt: issued.expiresAt };
    } catch (error) {
      rethrowActionError(error);
    }
  });
