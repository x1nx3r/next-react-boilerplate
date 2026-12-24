import { getActor } from "@/lib/identity/actor";
import {
  payrollErrorResponse,
  payrollJsonResponse,
  requirePayrollRouteActor,
} from "@/lib/payroll/http";
import { getMonthlyValue } from "@/lib/payroll/monthly-values";
import { getRequestId } from "@/lib/platform/errors";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const requestId = getRequestId(request);
  try {
    const actor = requirePayrollRouteActor(await getActor(), requestId);
    const url = new URL(request.url);
    const result = await getMonthlyValue(actor, {
      companyId: url.searchParams.get("companyId") ?? undefined,
      periodMonth: url.searchParams.get("periodMonth") ?? undefined,
      employeeId: url.searchParams.get("employeeId") ?? undefined,
    });
    const body = result.body;
    return payrollJsonResponse(
      {
        data: body.rows,
        periodMonth: body.periodMonth,
        monthlyizationMethod: body.monthlyizationMethod,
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
