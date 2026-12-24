import { getActor } from "@/lib/identity/actor";
import {
  payrollErrorResponse,
  payrollJsonResponse,
  readOptionalPayrollJsonBody,
  requirePayrollIdempotencyKey,
  requirePayrollRouteActor,
  stripClientRequestId,
} from "@/lib/payroll/http";
import { financeSignOff } from "@/lib/payroll/lifecycle";
import type { FinanceSignOffInput } from "@/lib/payroll/schemas";
import { getRequestId } from "@/lib/platform/errors";
export const dynamic = "force-dynamic";
export async function POST(
  request: Request,
  context: { params: Promise<{ runId: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = requirePayrollRouteActor(await getActor(), requestId);
    const { runId } = await context.params;
    const body = await readOptionalPayrollJsonBody(request);
    const idempotencyKey = requirePayrollIdempotencyKey(request, body);
    const input = stripClientRequestId(body);
    const result = await financeSignOff(
      actor,
      runId,
      input as FinanceSignOffInput,
      {
        idempotencyKey,
        scopeKey: `POST /api/v1/payroll/runs/${runId}/finance-sign-off`,
      },
    );
    return payrollJsonResponse({ data: result.body }, requestId, result.status);
  } catch (error) {
    return payrollErrorResponse(error, requestId);
  }
}
