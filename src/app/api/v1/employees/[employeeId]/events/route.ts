import { getActor } from "@/lib/identity/actor";
import {
  employeeErrorResponse,
  employeeJsonResponse,
  readEmployeeJsonBody,
  requireEmployeeIdempotencyKey,
  requireEmployeeRouteActor,
  stripClientRequestId,
} from "@/lib/people/employee-http";
import { listEmploymentEvents } from "@/lib/people/employment-event-queries";
import type { CreateEmploymentEventInput } from "@/lib/people/employment-event-schemas";
import { createEmploymentEvent } from "@/lib/people/employment-events";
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
    const url = new URL(request.url);
    const events = await listEmploymentEvents(actor, employeeId, {
      status: url.searchParams.get("status") ?? undefined,
    });
    return employeeJsonResponse({ data: events }, requestId);
  } catch (error) {
    return employeeErrorResponse(error, requestId);
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ employeeId: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = requireEmployeeRouteActor(await getActor(), requestId);
    const { employeeId } = await context.params;
    const body = await readEmployeeJsonBody(request);
    const idempotencyKey = requireEmployeeIdempotencyKey(request, body);
    const input = stripClientRequestId(body);
    const created = await createEmploymentEvent(
      actor,
      employeeId,
      input as CreateEmploymentEventInput,
      {
        idempotencyKey,
        scopeKey: `POST /api/v1/employees/${employeeId}/events`,
      },
    );
    return employeeJsonResponse({ data: created }, requestId, 201);
  } catch (error) {
    return employeeErrorResponse(error, requestId);
  }
}
