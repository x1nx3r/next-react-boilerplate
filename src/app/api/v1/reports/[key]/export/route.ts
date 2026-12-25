import { getActor } from "@/lib/identity/actor";
import { getRequestId } from "@/lib/platform/errors";
import { enforceActorRateLimit } from "@/lib/platform/rate-limit";
import {
  readReportingJsonBody,
  reportingErrorResponse,
  reportingJsonResponse,
  requireReportingIdempotencyKey,
  requireReportingRouteActor,
  stripReportingClientRequestId,
} from "@/lib/reporting/http";
import { requestExport } from "@/lib/reporting/export";
export const dynamic = "force-dynamic";
export async function POST(
  request: Request,
  context: { params: Promise<{ key: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = requireReportingRouteActor(await getActor(), requestId);
    enforceActorRateLimit(actor, "reports:export");
    const { key } = await context.params;
    const body = await readReportingJsonBody(request);
    const idempotencyKey = requireReportingIdempotencyKey(request, body);
    const input = stripReportingClientRequestId(body);
    const result = await requestExport(
      actor,
      {
        reportKey: key,
        format: input.format === undefined ? undefined : String(input.format),
        filters: input.filters,
        clientRequestId: idempotencyKey,
      },
      {
        idempotencyKey,
        scopeKey: `POST /api/v1/reports/${key}/export`,
        requestBody: input,
      },
    );
    return reportingJsonResponse({ data: result }, requestId, 201);
  } catch (error) {
    return reportingErrorResponse(error, requestId);
  }
}
