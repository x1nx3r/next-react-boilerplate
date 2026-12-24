import { getActor } from "@/lib/identity/actor";
import {
  performanceErrorResponse,
  performanceJsonResponse,
  readPerformanceJsonBody,
  requirePerformanceIdempotencyKey,
  requirePerformanceRouteActor,
  stripClientRequestId,
} from "@/lib/performance/http";
import { assignPeerReviewers } from "@/lib/performance/reviews";
import type { AssignPeerReviewersInput } from "@/lib/performance/schemas";
import { getRequestId } from "@/lib/platform/errors";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ cycleId: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = requirePerformanceRouteActor(await getActor(), requestId);
    const { cycleId } = await context.params;
    const body = await readPerformanceJsonBody(request);
    const idempotencyKey = requirePerformanceIdempotencyKey(request, body);
    const input = { ...stripClientRequestId(body), cycleId };
    const result = await assignPeerReviewers(
      actor,
      input as AssignPeerReviewersInput,
      {
        idempotencyKey,
        scopeKey: `POST /api/v1/performance/cycles/${cycleId}/peer-assignments`,
      },
    );
    return performanceJsonResponse({ data: result }, requestId, 201);
  } catch (error) {
    return performanceErrorResponse(error, requestId);
  }
}
