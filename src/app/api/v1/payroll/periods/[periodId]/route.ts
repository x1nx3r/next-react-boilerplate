import { getActor } from "@/lib/identity/actor";
import {
  payrollErrorResponse,
  payrollJsonResponse,
  requirePayrollRouteActor,
} from "@/lib/payroll/http";
import { getPeriod } from "@/lib/payroll/periods";
import { getRequestId } from "@/lib/platform/errors";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ periodId: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = requirePayrollRouteActor(await getActor(), requestId);
    const { periodId } = await context.params;
    const period = await getPeriod(actor, periodId);
    return payrollJsonResponse({ data: period }, requestId);
  } catch (error) {
    return payrollErrorResponse(error, requestId);
  }
}
