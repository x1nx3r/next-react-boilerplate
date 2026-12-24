import { getActor } from "@/lib/identity/actor";
import {
  createCompensation,
  listCompensations,
} from "@/lib/payroll/compensations";
import {
  payrollErrorResponse,
  payrollJsonResponse,
  parseLimitQuery,
  readPayrollJsonBody,
  requirePayrollIdempotencyKey,
  requirePayrollRouteActor,
  stripClientRequestId,
} from "@/lib/payroll/http";
import type { CreateCompensationInput } from "@/lib/payroll/schemas";
import { getRequestId } from "@/lib/platform/errors";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const requestId = getRequestId(request);
  try {
    const actor = requirePayrollRouteActor(await getActor(), requestId);
    const url = new URL(request.url);
    const result = await listCompensations(actor, {
      employeeId: url.searchParams.get("employeeId") ?? undefined,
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

export async function POST(request: Request) {
  const requestId = getRequestId(request);
  try {
    const actor = requirePayrollRouteActor(await getActor(), requestId);
    const body = await readPayrollJsonBody(request);
    const idempotencyKey = requirePayrollIdempotencyKey(request, body);
    const input = stripClientRequestId(body);
    const result = await createCompensation(
      actor,
      input as CreateCompensationInput,
      {
        idempotencyKey,
        scopeKey: "POST /api/v1/payroll/compensations",
      },
    );
    return payrollJsonResponse({ data: result.body }, requestId, result.status);
  } catch (error) {
    return payrollErrorResponse(error, requestId);
  }
}
