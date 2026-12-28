import {
  listEmployeeLeaveQuotaOverrides,
  setEmployeeLeaveQuotaOverride,
} from "@/lib/attendance/employee-policies";
import {
  leaveErrorResponse,
  leaveJsonResponse,
  readLeaveJsonBody,
  requireLeaveIdempotencyKey,
  requireLeaveRouteActor,
} from "@/lib/attendance/leave-http";
import { domainError, getRequestId } from "@/lib/platform/errors";
import { getPlatformPrisma } from "@/lib/platform/db";
import { hashRequest, withIdempotency } from "@/lib/platform/idempotency";
import { getActor } from "@/lib/identity/actor";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const requestId = getRequestId(request);
  try {
    const actor = requireLeaveRouteActor(await getActor(), requestId);
    const url = new URL(request.url);
    const employeeId = url.searchParams.get("employeeId")?.trim();
    if (!employeeId) {
      throw domainError("VALIDATION_FAILED", { employeeId: "required" });
    }
    const data = await listEmployeeLeaveQuotaOverrides(actor, employeeId);
    return leaveJsonResponse({ data }, requestId);
  } catch (error) {
    return leaveErrorResponse(error, requestId);
  }
}

export async function POST(request: Request) {
  const requestId = getRequestId(request);
  try {
    const actor = requireLeaveRouteActor(await getActor(), requestId);
    const body = await readLeaveJsonBody(request);
    const key = requireLeaveIdempotencyKey(request, body);
    const result = await withIdempotency(
      getPlatformPrisma(),
      {
        tenantId: actor.tenantId,
        scopeKey: "POST /api/v1/leave/quota-overrides",
        key,
        requestHash: hashRequest({ actorUserId: actor.userId, body }),
      },
      async (tx) => ({
        status: 201,
        body: {
          data: await setEmployeeLeaveQuotaOverride(
            actor,
            {
              employeeId:
                typeof body.employeeId === "string" ? body.employeeId : "",
              leaveTypeId:
                typeof body.leaveTypeId === "string" ? body.leaveTypeId : "",
              periodYear: Number(body.periodYear),
              annualQuota: Number(body.annualQuota),
              reason: typeof body.reason === "string" ? body.reason : "",
              expectedVersion:
                typeof body.expectedVersion === "number"
                  ? body.expectedVersion
                  : undefined,
            },
            { tx },
          ),
        },
      }),
    );
    return leaveJsonResponse(result.body, requestId, result.status);
  } catch (error) {
    return leaveErrorResponse(error, requestId);
  }
}
