import { getActor } from "@/lib/identity/actor";
import { domainError, getRequestId } from "@/lib/platform/errors";
import { enforceActorRateLimit } from "@/lib/platform/rate-limit";
import {
  parseLimitQuery,
  readReportingJsonBody,
  reportingErrorResponse,
  reportingJsonResponse,
  requireReportingIdempotencyKey,
  requireReportingRouteActor,
  stripReportingClientRequestId,
} from "@/lib/reporting/http";
import { listExports, requestExport } from "@/lib/reporting/export";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const requestId = getRequestId(request);
  try {
    const actor = requireReportingRouteActor(await getActor(), requestId);
    const url = new URL(request.url);
    const result = await listExports(actor, {
      limit: parseLimitQuery(url.searchParams.get("limit")),
      cursor: url.searchParams.get("cursor") ?? undefined,
    });
    return reportingJsonResponse(
      { data: result.data, nextCursor: result.nextCursor },
      requestId,
    );
  } catch (error) {
    return reportingErrorResponse(error, requestId);
  }
}
export async function POST(request: Request) {
  const requestId = getRequestId(request);
  try {
    const actor = requireReportingRouteActor(await getActor(), requestId);
    enforceActorRateLimit(actor, "exports:request");
    const body = await readReportingJsonBody(request);
    const idempotencyKey = requireReportingIdempotencyKey(request, body);
    const input = stripReportingClientRequestId(body);
    const reportKey =
      typeof input.reportKey === "string" ? input.reportKey.trim() : "";
    if (reportKey.length === 0) {
      throw domainError("VALIDATION_FAILED", {
        reportKey: "must_not_be_empty",
      });
    }
    const result = await requestExport(
      actor,
      {
        reportKey,
        format: input.format === undefined ? undefined : String(input.format),
        filters: input.filters,
        clientRequestId: idempotencyKey,
      },
      {
        idempotencyKey,
        scopeKey: "POST /api/v1/exports",
        requestBody: input,
      },
    );
    return reportingJsonResponse({ data: result }, requestId, 201);
  } catch (error) {
    return reportingErrorResponse(error, requestId);
  }
}
