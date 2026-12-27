import { getActor } from "@/lib/identity/actor";
import { getRequestId } from "@/lib/platform/errors";
import { hashRequest, withIdempotency } from "@/lib/platform/idempotency";
import { getPlatformPrisma } from "@/lib/platform/db";
import {
  payrollErrorResponse,
  payrollJsonResponse,
  readPayrollJsonBody,
  requirePayrollIdempotencyKey,
  requirePayrollRouteActor,
  stripClientRequestId,
} from "@/lib/payroll/http";
import { retryPayrollPaymentAttempt } from "@/lib/payroll/integration";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const requestId = getRequestId(request);
  try {
    const actor = requirePayrollRouteActor(await getActor(), requestId);
    const body = await readPayrollJsonBody(request);
    const idempotencyKey = requirePayrollIdempotencyKey(request, body);
    const input = stripClientRequestId(body);
    const paymentAttemptId =
      typeof input.paymentAttemptId === "string" ? input.paymentAttemptId : "";
    const reason = typeof input.reason === "string" ? input.reason : null;
    const result = await withIdempotency(
      getPlatformPrisma(),
      {
        tenantId: actor.tenantId,
        scopeKey: "POST /api/v1/payroll/integration/retry",
        key: idempotencyKey,
        requestHash: hashRequest({
          actorUserId: actor.userId,
          payload: { ...input, paymentAttemptId },
        }),
      },
      async (tx) => ({
        status: 200,
        body: {
          data: await retryPayrollPaymentAttempt(
            actor,
            { paymentAttemptId, reason },
            tx,
          ),
        },
      }),
    );
    return payrollJsonResponse(result.body, requestId, result.status);
  } catch (error) {
    return payrollErrorResponse(error, requestId);
  }
}
