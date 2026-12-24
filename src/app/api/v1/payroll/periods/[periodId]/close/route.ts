import { getActor } from "@/lib/identity/actor";
import {
  payrollErrorResponse,
  payrollJsonResponse,
  readOptionalPayrollJsonBody,
  requirePayrollIdempotencyKey,
  requirePayrollRouteActor,
  stripClientRequestId,
} from "@/lib/payroll/http";
import { closePeriod } from "@/lib/payroll/periods";
import { getRequestId } from "@/lib/platform/errors";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ periodId: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = requirePayrollRouteActor(await getActor(), requestId);
    const { periodId } = await context.params;
    const body = await readOptionalPayrollJsonBody(request);
    const idempotencyKey = requirePayrollIdempotencyKey(request, body);
    stripClientRequestId(body);
    const result = await closePeriod(actor, periodId, {
      idempotencyKey,
      scopeKey: `POST /api/v1/payroll/periods/${periodId}/close`,
    });
    return payrollJsonResponse({ data: result.body }, requestId, result.status);
  } catch (error) {
    return payrollErrorResponse(error, requestId);
  }
}
