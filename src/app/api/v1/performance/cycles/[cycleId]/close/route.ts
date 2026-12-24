import { getActor } from "@/lib/identity/actor";
import {
  performanceErrorResponse,
  performanceJsonResponse,
  readPerformanceJsonBody,
  requirePerformanceIdempotencyKey,
  requirePerformanceRouteActor,
  stripClientRequestId,
} from "@/lib/performance/http";
import { closeCycle } from "@/lib/performance/cycles";
import type { CloseCycleInput } from "@/lib/performance/schemas";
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
    const input = stripClientRequestId(body);
    const result = await closeCycle(actor, cycleId, input as CloseCycleInput, {
      idempotencyKey,
      scopeKey: `POST /api/v1/performance/cycles/${cycleId}/close`,
    });
    return performanceJsonResponse({ data: result }, requestId);
  } catch (error) {
    return performanceErrorResponse(error, requestId);
  }
}
