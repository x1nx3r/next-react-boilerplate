import { getActor } from "@/lib/identity/actor";
import { rehireEmployee } from "@/lib/people/employees";
import type { RehireEmployeeInput } from "@/lib/people/employee-schemas";
import {
  employeeErrorResponse,
  employeeJsonResponse,
  readEmployeeJsonBody,
  requireEmployeeIdempotencyKey,
  requireEmployeeRouteActor,
  stripClientRequestId,
} from "@/lib/people/employee-http";
import { getRequestId } from "@/lib/platform/errors";

export const dynamic = "force-dynamic";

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
    const created = await rehireEmployee(
      actor,
      employeeId,
      input as RehireEmployeeInput,
      {
        idempotencyKey,
        scopeKey: `POST /api/v1/employees/${employeeId}/rehire`,
      },
    );
    return employeeJsonResponse({ data: created }, requestId, 201);
  } catch (error) {
    return employeeErrorResponse(error, requestId);
  }
}
