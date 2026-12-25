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
import { createSavedView, listSavedViews } from "@/lib/reporting/saved-views";
export const dynamic = "force-dynamic";
export async function GET(
  request: Request,
  context: { params: Promise<{ key: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = requireReportingRouteActor(await getActor(), requestId);
    const { key } = await context.params;
    const views = await listSavedViews(actor, { reportKey: key });
    return reportingJsonResponse({ data: views }, requestId);
  } catch (error) {
    return reportingErrorResponse(error, requestId);
  }
}
export async function POST(
  request: Request,
  context: { params: Promise<{ key: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = requireReportingRouteActor(await getActor(), requestId);
    const { key } = await context.params;
    const body = await readReportingJsonBody(request);
    const idempotencyKey = requireReportingIdempotencyKey(request, body);
    const input = stripReportingClientRequestId(body);
    const created = await createSavedView(
      actor,
      {
        reportKey: key,
        name: input.name as string,
        filters: input.filters,
        sort: input.sort,
        visibility:
          input.visibility === undefined ? undefined : String(input.visibility),
      },
      {
        idempotencyKey,
        scopeKey: `POST /api/v1/reports/${key}/views`,
        requestBody: input,
      },
    );
    return reportingJsonResponse({ data: created }, requestId, 201);
  } catch (error) {
    return reportingErrorResponse(error, requestId);
  }
}
