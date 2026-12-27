import { getActor } from "@/lib/identity/actor";
import { purgeEmployee } from "@/lib/identity/purge";
import type { PurgeEmployeeInput } from "@/lib/identity/schemas";
import {
  employeeErrorResponse,
  employeeJsonResponse,
  readEmployeeJsonBody,
  requireEmployeeIdempotencyKey,
  requireEmployeeRouteActor,
  stripClientRequestId,
} from "@/lib/people/employee-http";
import { getPlatformPrisma } from "@/lib/platform/db";
import { getRequestId } from "@/lib/platform/errors";
import { hashRequest, withIdempotency } from "@/lib/platform/idempotency";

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
    const key = requireEmployeeIdempotencyKey(request, body);
    const input = stripClientRequestId(body);
    const result = await withIdempotency(
      getPlatformPrisma(),
      {
        tenantId: actor.tenantId,
        scopeKey: `POST /api/v1/employees/${employeeId}/purge`,
        key,
        requestHash: hashRequest(body),
      },
      async (tx) => ({
        status: 200,
        body: {
          data: await purgeEmployee(
            actor,
            employeeId,
            input as PurgeEmployeeInput,
            tx,
          ),
        },
      }),
    );
    return employeeJsonResponse(result.body, requestId, result.status);
  } catch (error) {
    return employeeErrorResponse(error, requestId);
  }
}
