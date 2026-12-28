import {
  getEmployeeWfhPolicySnapshot,
  setEmployeeWfhPolicy,
} from "@/lib/attendance/employee-policies";
import { requireIdempotencyKey } from "@/lib/attendance/schemas";
import {
  errorResponse,
  jsonResponse,
  readJsonBody,
  requireRouteActor,
} from "@/lib/documents/http";
import { getActor } from "@/lib/identity/actor";
import { getPlatformPrisma } from "@/lib/platform/db";
import { getRequestId } from "@/lib/platform/errors";
import { hashRequest, withIdempotency } from "@/lib/platform/idempotency";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ employeeId: string }> },
) {
  const requestId = getRequestId(_request);
  try {
    const actor = {
      ...requireRouteActor(await getActor()),
      requestId,
    };
    const { employeeId } = await context.params;
    const snapshot = await getEmployeeWfhPolicySnapshot(actor, employeeId);
    return jsonResponse({ data: snapshot }, requestId);
  } catch (error) {
    return errorResponse(error, requestId);
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ employeeId: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = {
      ...requireRouteActor(await getActor()),
      requestId,
    };
    const body = await readJsonBody(request);
    const key = requireIdempotencyKey(request, body);
    const { employeeId } = await context.params;
    const result = await withIdempotency(
      getPlatformPrisma(),
      {
        tenantId: actor.tenantId,
        scopeKey: `POST /api/v1/attendance/employees/${employeeId}/wfh-policy`,
        key,
        requestHash: hashRequest({ actorUserId: actor.userId, body }),
      },
      async (tx) => ({
        status: 201,
        body: {
          data: await setEmployeeWfhPolicy(
            actor,
            {
              employeeId,
              effectiveFrom:
                typeof body.effectiveFrom === "string"
                  ? body.effectiveFrom
                  : "",
              wfhEnabled:
                typeof body.wfhEnabled === "boolean" ? body.wfhEnabled : null,
              quotaPeriod:
                body.quotaPeriod === "MONTHLY" || body.quotaPeriod === "WEEKLY"
                  ? body.quotaPeriod
                  : null,
              quotaDays:
                typeof body.quotaDays === "number"
                  ? body.quotaDays
                  : body.quotaDays === null
                    ? null
                    : null,
              reason: typeof body.reason === "string" ? body.reason : "",
            },
            { tx },
          ),
        },
      }),
    );
    return jsonResponse(result.body, requestId, result.status);
  } catch (error) {
    return errorResponse(error, requestId);
  }
}
