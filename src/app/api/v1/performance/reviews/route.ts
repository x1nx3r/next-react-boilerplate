import { getActor } from "@/lib/identity/actor";
import {
  performanceErrorResponse,
  performanceJsonResponse,
  readPerformanceJsonBody,
  requirePerformanceIdempotencyKey,
  requirePerformanceRouteActor,
  stripClientRequestId,
} from "@/lib/performance/http";
import { listReviews } from "@/lib/performance/queries";
import { submitAssessment } from "@/lib/performance/reviews";
import type { SubmitAssessmentInput } from "@/lib/performance/schemas";
import { getRequestId } from "@/lib/platform/errors";

export const dynamic = "force-dynamic";

function parseLimit(value: string | null): number | undefined {
  if (!value || !/^\d+$/.test(value)) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
}

export async function GET(request: Request) {
  const requestId = getRequestId(request);
  try {
    const actor = requirePerformanceRouteActor(await getActor(), requestId);
    const url = new URL(request.url);
    const result = await listReviews(actor, {
      cycleId: url.searchParams.get("cycleId") ?? undefined,
      employeeId: url.searchParams.get("employeeId") ?? undefined,
      reviewType: url.searchParams.get("reviewType") ?? undefined,
      cursor: url.searchParams.get("cursor") ?? undefined,
      limit: parseLimit(url.searchParams.get("limit")),
    });
    return performanceJsonResponse(
      { data: result.data, nextCursor: result.nextCursor },
      requestId,
    );
  } catch (error) {
    return performanceErrorResponse(error, requestId);
  }
}

export async function POST(request: Request) {
  const requestId = getRequestId(request);
  try {
    const actor = requirePerformanceRouteActor(await getActor(), requestId);
    const body = await readPerformanceJsonBody(request);
    const idempotencyKey = requirePerformanceIdempotencyKey(request, body);
    const input = stripClientRequestId(body);
    const result = await submitAssessment(
      actor,
      input as SubmitAssessmentInput,
      {
        idempotencyKey,
        scopeKey: "POST /api/v1/performance/reviews",
      },
    );
    return performanceJsonResponse({ data: result }, requestId, 201);
  } catch (error) {
    return performanceErrorResponse(error, requestId);
  }
}
