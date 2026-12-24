import { getActor } from "@/lib/identity/actor";
import { listCompensations } from "@/lib/payroll/compensations";
import {
  payrollErrorResponse,
  payrollJsonResponse,
  parseLimitQuery,
  requirePayrollRouteActor,
} from "@/lib/payroll/http";
import { getRequestId } from "@/lib/platform/errors";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ employeeId: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = requirePayrollRouteActor(await getActor(), requestId);
    const { employeeId } = await context.params;
    const url = new URL(request.url);
    const result = await listCompensations(actor, {
      employeeId,
      companyId: url.searchParams.get("companyId") ?? undefined,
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
