import { getActor } from "@/lib/identity/actor";
import {
  performanceErrorResponse,
  performanceJsonResponse,
  requirePerformanceRouteActor,
} from "@/lib/performance/http";
import { getCompetencyGap } from "@/lib/performance/queries";
import { getRequestId } from "@/lib/platform/errors";
export const dynamic = "force-dynamic";
export async function GET(
  request: Request,
  context: { params: Promise<{ gapId: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = requirePerformanceRouteActor(await getActor(), requestId);
    const { gapId } = await context.params;
    const gap = await getCompetencyGap(actor, gapId);
    return performanceJsonResponse({ data: gap }, requestId);
  } catch (error) {
    return performanceErrorResponse(error, requestId);
  }
}
