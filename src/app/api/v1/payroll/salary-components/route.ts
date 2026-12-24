import { getActor } from "@/lib/identity/actor";
import {
  payrollErrorResponse,
  payrollJsonResponse,
  parseLimitQuery,
  readPayrollJsonBody,
  requirePayrollIdempotencyKey,
  requirePayrollRouteActor,
  stripClientRequestId,
} from "@/lib/payroll/http";
import type { UpsertSalaryComponentInput } from "@/lib/payroll/schemas";
import {
  listSalaryComponents,
  upsertSalaryComponent,
} from "@/lib/payroll/salary-components";
import { getRequestId } from "@/lib/platform/errors";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const requestId = getRequestId(request);
  try {
    const actor = requirePayrollRouteActor(await getActor(), requestId);
    const url = new URL(request.url);
    const result = await listSalaryComponents(actor, {
      type: url.searchParams.get("type") ?? undefined,
      status: url.searchParams.get("status") ?? undefined,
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
    const result = await upsertSalaryComponent(
      actor,
      input as UpsertSalaryComponentInput,
      {
        idempotencyKey,
        scopeKey: "POST /api/v1/payroll/salary-components",
      },
    );
    return payrollJsonResponse({ data: result.body }, requestId, result.status);
  } catch (error) {
    return payrollErrorResponse(error, requestId);
  }
}
