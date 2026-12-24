import { getActor } from "@/lib/identity/actor";
import {
  payrollErrorResponse,
  payrollJsonResponse,
  requirePayrollRouteActor,
} from "@/lib/payroll/http";
import { getPayslip } from "@/lib/payroll/payslips";
import { getRequestId } from "@/lib/platform/errors";
export const dynamic = "force-dynamic";
export async function GET(
  request: Request,
  context: { params: Promise<{ payslipId: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = requirePayrollRouteActor(await getActor(), requestId);
    const { payslipId } = await context.params;
    const payslip = await getPayslip(actor, payslipId);
    return payrollJsonResponse({ data: payslip }, requestId);
  } catch (error) {
    return payrollErrorResponse(error, requestId);
  }
}
