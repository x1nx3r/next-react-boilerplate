import { getActor } from "@/lib/identity/actor";
import {
  payrollErrorResponse,
  payrollJsonResponse,
  requirePayrollRouteActor,
} from "@/lib/payroll/http";
import { getRunVariance } from "@/lib/payroll/variance";
import { getRequestId } from "@/lib/platform/errors";
export const dynamic = "force-dynamic";
export async function GET(
  request: Request,
  context: { params: Promise<{ runId: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = requirePayrollRouteActor(await getActor(), requestId);
    const { runId } = await context.params;
    const result = await getRunVariance(actor, runId);
    const body = result.body;
    return payrollJsonResponse(
      {
        data: body.rows,
        currentRunId: body.currentRunId,
        previousRunId: body.previousRunId,
        threshold: body.threshold,
        ...("maskedFields" in body && body.maskedFields
          ? { maskedFields: body.maskedFields }
          : {}),
      },
      requestId,
    );
  } catch (error) {
    return payrollErrorResponse(error, requestId);
  }
}
