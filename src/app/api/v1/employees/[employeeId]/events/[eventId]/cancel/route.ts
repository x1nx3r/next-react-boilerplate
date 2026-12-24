import { getActor } from "@/lib/identity/actor";
import {
  employeeErrorResponse,
  employeeJsonResponse,
  readEmployeeJsonBody,
  requireEmployeeIdempotencyKey,
  requireEmployeeRouteActor,
  stripClientRequestId,
} from "@/lib/people/employee-http";
import type { CancelEmploymentEventInput } from "@/lib/people/employment-event-schemas";
import { cancelEmploymentEvent } from "@/lib/people/employment-events";
import { getRequestId } from "@/lib/platform/errors";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ employeeId: string; eventId: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = requireEmployeeRouteActor(await getActor(), requestId);
    const { employeeId, eventId } = await context.params;
    const body = await readEmployeeJsonBody(request);
    const idempotencyKey = requireEmployeeIdempotencyKey(request, body);
    const input = stripClientRequestId(body);
    const cancelled = await cancelEmploymentEvent(
      actor,
      employeeId,
      eventId,
      input as CancelEmploymentEventInput,
      {
        idempotencyKey,
        scopeKey: `POST /api/v1/employees/${employeeId}/events/${eventId}/cancel`,
      },
    );
    return employeeJsonResponse({ data: cancelled }, requestId);
  } catch (error) {
    return employeeErrorResponse(error, requestId);
  }
}
