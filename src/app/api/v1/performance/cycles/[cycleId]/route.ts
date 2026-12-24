import { getActor } from "@/lib/identity/actor";
import {
  performanceErrorResponse,
  performanceJsonResponse,
  readPerformanceJsonBody,
  requirePerformanceIdempotencyKey,
  requirePerformanceRouteActor,
  stripClientRequestId,
} from "@/lib/performance/http";
import { updateCycle } from "@/lib/performance/cycles";
import { getCycle } from "@/lib/performance/queries";
import type { UpdateCycleInput } from "@/lib/performance/schemas";
import { getRequestId } from "@/lib/platform/errors";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ cycleId: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = requirePerformanceRouteActor(await getActor(), requestId);
    const { cycleId } = await context.params;
    const cycle = await getCycle(actor, cycleId);
    return performanceJsonResponse({ data: cycle }, requestId);
  } catch (error) {
    return performanceErrorResponse(error, requestId);
  }
}

export async function PATCH(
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
    const updated = await updateCycle(
      actor,
      cycleId,
      input as UpdateCycleInput,
      {
        idempotencyKey,
        scopeKey: `PATCH /api/v1/performance/cycles/${cycleId}`,
      },
    );
    return performanceJsonResponse({ data: updated }, requestId);
  } catch (error) {
    return performanceErrorResponse(error, requestId);
  }
}
