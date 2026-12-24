import { getActor } from "@/lib/identity/actor";
import {
  payrollErrorResponse,
  payrollJsonResponse,
  parseLimitQuery,
  requirePayrollRouteActor,
} from "@/lib/payroll/http";
import { listAdjustments } from "@/lib/payroll/adjustments";
import { getRequestId } from "@/lib/platform/errors";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const requestId = getRequestId(request);
  try {
    const actor = requirePayrollRouteActor(await getActor(), requestId);
    const url = new URL(request.url);
    const result = await listAdjustments(actor, {
      runId: url.searchParams.get("runId") ?? undefined,
      employeeId: url.searchParams.get("employeeId") ?? undefined,
      companyId: url.searchParams.get("companyId") ?? undefined,
      status: url.searchParams.get("status") ?? undefined,
      limit: parseLimitQuery(url.searchParams.get("limit")),
      cursor: url.searchParams.get("cursor") ?? undefined,
    });
    return payrollJsonResponse(
      { data: result.data, nextCursor: result.nextCursor },
      requestId,
    );
  } catch (error) {
    return payrollErrorResponse(error, requestId);
  }
}
