import { getActor } from "@/lib/identity/actor";
import {
  payrollErrorResponse,
  payrollJsonResponse,
  readPayrollJsonBody,
  requirePayrollIdempotencyKey,
  requirePayrollRouteActor,
  stripClientRequestId,
} from "@/lib/payroll/http";
import { finalizeRun } from "@/lib/payroll/lifecycle";
import type { FinalizeRunInput } from "@/lib/payroll/schemas";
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
    const body = await readPayrollJsonBody(request);
    const idempotencyKey = requirePayrollIdempotencyKey(request, body);
    const input = stripClientRequestId(body);
    const result = await finalizeRun(actor, runId, input as FinalizeRunInput, {
      idempotencyKey,
      scopeKey: `POST /api/v1/payroll/runs/${runId}/finalize`,
    });
    return payrollJsonResponse({ data: result.body }, requestId, result.status);
  } catch (error) {
    return payrollErrorResponse(error, requestId);
  }
}
