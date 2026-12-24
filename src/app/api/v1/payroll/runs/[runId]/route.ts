import { getActor } from "@/lib/identity/actor";
import {
  payrollErrorResponse,
  payrollJsonResponse,
  requirePayrollRouteActor,
} from "@/lib/payroll/http";
import { getRun } from "@/lib/payroll/runs";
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
    const run = await getRun(actor, runId);
    return payrollJsonResponse({ data: run }, requestId);
  } catch (error) {
    return payrollErrorResponse(error, requestId);
  }
}
