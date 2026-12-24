import { getActor } from "@/lib/identity/actor";
import {
  employeeErrorResponse,
  employeeJsonResponse,
  requireEmployeeRouteActor,
} from "@/lib/people/employee-http";
import { getEmployeeTimeline } from "@/lib/people/employment-event-queries";
import { getRequestId } from "@/lib/platform/errors";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ employeeId: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = requireEmployeeRouteActor(await getActor(), requestId);
    const { employeeId } = await context.params;
    const events = await getEmployeeTimeline(actor, employeeId);
    return employeeJsonResponse({ data: events }, requestId);
  } catch (error) {
    return employeeErrorResponse(error, requestId);
  }
}
