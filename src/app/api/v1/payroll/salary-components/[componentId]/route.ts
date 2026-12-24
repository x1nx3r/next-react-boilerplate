import { getActor } from "@/lib/identity/actor";
import {
  payrollErrorResponse,
  payrollJsonResponse,
  readPayrollJsonBody,
  requirePayrollIdempotencyKey,
  requirePayrollRouteActor,
  stripClientRequestId,
} from "@/lib/payroll/http";
import type { UpdateSalaryComponentInput } from "@/lib/payroll/schemas";
import {
  getSalaryComponent,
  updateSalaryComponent,
} from "@/lib/payroll/salary-components";
import { getRequestId } from "@/lib/platform/errors";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ componentId: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = requirePayrollRouteActor(await getActor(), requestId);
    const { componentId } = await context.params;
    const component = await getSalaryComponent(actor, componentId);
    return payrollJsonResponse({ data: component }, requestId);
  } catch (error) {
    return payrollErrorResponse(error, requestId);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ componentId: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = requirePayrollRouteActor(await getActor(), requestId);
    const { componentId } = await context.params;
    const body = await readPayrollJsonBody(request);
    const idempotencyKey = requirePayrollIdempotencyKey(request, body);
    const input = stripClientRequestId(body);
    const result = await updateSalaryComponent(
      actor,
      componentId,
      input as UpdateSalaryComponentInput,
      {
        idempotencyKey,
        scopeKey: `PATCH /api/v1/payroll/salary-components/${componentId}`,
      },
    );
    return payrollJsonResponse({ data: result.body }, requestId, result.status);
  } catch (error) {
    return payrollErrorResponse(error, requestId);
  }
}
