import { getActor } from "@/lib/identity/actor";
import {
  performanceErrorResponse,
  performanceJsonResponse,
  readPerformanceJsonBody,
  requirePerformanceIdempotencyKey,
  requirePerformanceRouteActor,
  stripClientRequestId,
} from "@/lib/performance/http";
import { upsertCompetency } from "@/lib/performance/competencies";
import { getCompetency } from "@/lib/performance/queries";
import type { UpsertCompetencyInput } from "@/lib/performance/schemas";
import { getRequestId } from "@/lib/platform/errors";
export const dynamic = "force-dynamic";
export async function GET(
  request: Request,
  context: { params: Promise<{ competencyId: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = requirePerformanceRouteActor(await getActor(), requestId);
    const { competencyId } = await context.params;
    const competency = await getCompetency(actor, competencyId);
    return performanceJsonResponse({ data: competency }, requestId);
  } catch (error) {
    return performanceErrorResponse(error, requestId);
  }
}
export async function PATCH(
  request: Request,
  context: { params: Promise<{ competencyId: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = requirePerformanceRouteActor(await getActor(), requestId);
    const { competencyId } = await context.params;
    const body = await readPerformanceJsonBody(request);
    const idempotencyKey = requirePerformanceIdempotencyKey(request, body);
    const input = stripClientRequestId(body);
    const updated = await upsertCompetency(
      actor,
      { ...(input as UpsertCompetencyInput), id: competencyId },
      {
        idempotencyKey,
        scopeKey: `PATCH /api/v1/performance/competencies/${competencyId}`,
      },
    );
    return performanceJsonResponse({ data: updated }, requestId);
  } catch (error) {
    return performanceErrorResponse(error, requestId);
  }
}
