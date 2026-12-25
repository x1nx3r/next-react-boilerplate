import { getActor } from "@/lib/identity/actor";
import { getRequestId } from "@/lib/platform/errors";
import {
  readReportingJsonBody,
  reportingErrorResponse,
  reportingJsonResponse,
  requireReportingIdempotencyKey,
  requireReportingRouteActor,
  stripReportingClientRequestId,
} from "@/lib/reporting/http";
import { deleteSavedView, updateSavedView } from "@/lib/reporting/saved-views";
export const dynamic = "force-dynamic";
export async function PATCH(
  request: Request,
  context: { params: Promise<{ key: string; viewId: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = requireReportingRouteActor(await getActor(), requestId);
    const { key, viewId } = await context.params;
    const body = await readReportingJsonBody(request);
    const idempotencyKey = requireReportingIdempotencyKey(request, body);
    const input = stripReportingClientRequestId(body);
    const updated = await updateSavedView(
      actor,
      viewId,
      {
        ...(input.name !== undefined ? { name: input.name as string } : {}),
        ...(input.filters !== undefined ? { filters: input.filters } : {}),
        ...(input.sort !== undefined ? { sort: input.sort } : {}),
        ...(input.visibility !== undefined
          ? { visibility: String(input.visibility) }
          : {}),
      },
      {
        idempotencyKey,
        scopeKey: `PATCH /api/v1/reports/${key}/views/${viewId}`,
        requestBody: input,
      },
    );
    return reportingJsonResponse({ data: updated }, requestId);
  } catch (error) {
    return reportingErrorResponse(error, requestId);
  }
}
export async function DELETE(
  request: Request,
  context: { params: Promise<{ key: string; viewId: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = requireReportingRouteActor(await getActor(), requestId);
    const { key, viewId } = await context.params;
    const body = await readReportingJsonBody(request, { allowEmpty: true });
    const idempotencyKey = requireReportingIdempotencyKey(request, body);
    const input = stripReportingClientRequestId(body);
    const deleted = await deleteSavedView(actor, viewId, {
      idempotencyKey,
      scopeKey: `DELETE /api/v1/reports/${key}/views/${viewId}`,
      requestBody: input,
    });
    return reportingJsonResponse({ data: deleted }, requestId);
  } catch (error) {
    return reportingErrorResponse(error, requestId);
  }
}
