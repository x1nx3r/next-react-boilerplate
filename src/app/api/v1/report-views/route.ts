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
export async function GET(request: Request) {
  const requestId = getRequestId(request);
  try {
    const actor = requireReportingRouteActor(await getActor(), requestId);
    const url = new URL(request.url);
    const reportKey = url.searchParams.get("reportKey") ?? undefined;
    const views = await listSavedViews(actor, {
      reportKey: reportKey?.trim() || undefined,
    });
    return reportingJsonResponse({ data: views }, requestId);
  } catch (error) {
    return reportingErrorResponse(error, requestId);
  }
}
export async function POST(request: Request) {
  const requestId = getRequestId(request);
  try {
    const actor = requireReportingRouteActor(await getActor(), requestId);
    const body = await readReportingJsonBody(request);
    const idempotencyKey = requireReportingIdempotencyKey(request, body);
    const input = stripReportingClientRequestId(body);
    const reportKey =
      typeof input.reportKey === "string" ? input.reportKey.trim() : "";
    const created = await createSavedView(
      actor,
      {
        reportKey,
        name: input.name as string,
        filters: input.filters,
        sort: input.sort,
        visibility:
          input.visibility === undefined ? undefined : String(input.visibility),
      },
      {
        idempotencyKey,
        scopeKey: "POST /api/v1/report-views",
        requestBody: input,
      },
    );
    return reportingJsonResponse({ data: created }, requestId, 201);
  } catch (error) {
    return reportingErrorResponse(error, requestId);
  }
}
