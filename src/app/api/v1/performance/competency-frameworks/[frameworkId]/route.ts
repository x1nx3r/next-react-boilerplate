import { getActor } from "@/lib/identity/actor";
import {
  performanceErrorResponse,
  performanceJsonResponse,
  readPerformanceJsonBody,
  requirePerformanceIdempotencyKey,
  requirePerformanceRouteActor,
  stripClientRequestId,
} from "@/lib/performance/http";
import { upsertCompetencyFramework } from "@/lib/performance/competencies";
import { getCompetencyFramework } from "@/lib/performance/queries";
import type { UpsertCompetencyFrameworkInput } from "@/lib/performance/schemas";
import { getRequestId } from "@/lib/platform/errors";
export const dynamic = "force-dynamic";
export async function GET(
  request: Request,
  context: { params: Promise<{ frameworkId: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = requirePerformanceRouteActor(await getActor(), requestId);
    const { frameworkId } = await context.params;
    const framework = await getCompetencyFramework(actor, frameworkId);
    return performanceJsonResponse({ data: framework }, requestId);
  } catch (error) {
    return performanceErrorResponse(error, requestId);
  }
}
export async function PATCH(
  request: Request,
  context: { params: Promise<{ frameworkId: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = requirePerformanceRouteActor(await getActor(), requestId);
    const { frameworkId } = await context.params;
    const body = await readPerformanceJsonBody(request);
    const idempotencyKey = requirePerformanceIdempotencyKey(request, body);
    const input = stripClientRequestId(body);
    const updated = await upsertCompetencyFramework(
      actor,
      { ...(input as UpsertCompetencyFrameworkInput), id: frameworkId },
      {
        idempotencyKey,
        scopeKey: `PATCH /api/v1/performance/competency-frameworks/${frameworkId}`,
      },
    );
    return performanceJsonResponse({ data: updated }, requestId);
  } catch (error) {
    return performanceErrorResponse(error, requestId);
  }
}
