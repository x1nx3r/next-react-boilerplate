import { getActor } from "@/lib/identity/actor";
import {
  performanceErrorResponse,
  performanceJsonResponse,
  requirePerformanceRouteActor,
} from "@/lib/performance/http";
import { getCycleResultsForBonus } from "@/lib/performance/queries";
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
    const result = await getCycleResultsForBonus(actor, cycleId);
    return performanceJsonResponse({ data: result }, requestId);
  } catch (error) {
    return performanceErrorResponse(error, requestId);
  }
}
