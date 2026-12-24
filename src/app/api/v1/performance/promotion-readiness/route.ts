import { getActor } from "@/lib/identity/actor";
import {
  performanceErrorResponse,
  performanceJsonResponse,
  requirePerformanceRouteActor,
} from "@/lib/performance/http";
import { getPromotionReadiness } from "@/lib/performance/career";
import { resolveActorEmployeeId } from "@/lib/identity/scope";
import { domainError, getRequestId } from "@/lib/platform/errors";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const requestId = getRequestId(request);
  try {
    const actor = requirePerformanceRouteActor(await getActor(), requestId);
    const url = new URL(request.url);
    const employeeId =
      url.searchParams.get("employeeId")?.trim() ||
      (await resolveActorEmployeeId(actor));
    if (!employeeId) {
      throw domainError("VALIDATION_FAILED", {
        employeeId: "validation.required",
      });
    }
    const readiness = await getPromotionReadiness(actor, employeeId);
    return performanceJsonResponse({ data: readiness }, requestId);
  } catch (error) {
    return performanceErrorResponse(error, requestId);
  }
}
