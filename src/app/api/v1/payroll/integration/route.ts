import { getActor } from "@/lib/identity/actor";
import { getRequestId } from "@/lib/platform/errors";
import {
  payrollErrorResponse,
  payrollJsonResponse,
  requirePayrollRouteActor,
} from "@/lib/payroll/http";
import { getPayrollIntegrationStatus } from "@/lib/payroll/integration";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const requestId = getRequestId(request);
  try {
    const actor = requirePayrollRouteActor(await getActor(), requestId);
    const url = new URL(request.url);
    const companyId = url.searchParams.get("companyId")?.trim() || null;
    const status = await getPayrollIntegrationStatus(actor, { companyId });
    return payrollJsonResponse({ data: status }, requestId);
  } catch (error) {
    return payrollErrorResponse(error, requestId);
  }
}
