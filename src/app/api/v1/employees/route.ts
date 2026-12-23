import { getActor } from "@/lib/identity/actor";
import { createEmployee } from "@/lib/people/employees";
import {
  employeeErrorResponse,
  employeeJsonResponse,
  readEmployeeJsonBody,
  requireEmployeeIdempotencyKey,
  requireEmployeeRouteActor,
  stripClientRequestId,
} from "@/lib/people/employee-http";
import { listEmployees } from "@/lib/people/employee-queries";
import type { CreateEmployeeInput } from "@/lib/people/employee-schemas";
import { getRequestId } from "@/lib/platform/errors";

export const dynamic = "force-dynamic";

function parseLimit(value: string | null): number | undefined {
  if (!value || !/^\d+$/.test(value)) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
}

export async function GET(request: Request) {
  const requestId = getRequestId(request);
  try {
    const actor = requireEmployeeRouteActor(await getActor(), requestId);
    const url = new URL(request.url);
    const result = await listEmployees(actor, {
      q: url.searchParams.get("q") ?? undefined,
      orgUnitId: url.searchParams.get("orgUnitId") ?? undefined,
      status: url.searchParams.get("status") ?? undefined,
      employmentTypeId: url.searchParams.get("employmentTypeId") ?? undefined,
      contractExpiringBefore:
        url.searchParams.get("contractExpiringBefore") ?? undefined,
      cursor: url.searchParams.get("cursor") ?? undefined,
      limit: parseLimit(url.searchParams.get("limit")),
      sort: url.searchParams.get("sort") ?? undefined,
      order: url.searchParams.get("order") ?? undefined,
    });
    return employeeJsonResponse(
      { data: result.data, nextCursor: result.nextCursor },
      requestId,
    );
  } catch (error) {
    return employeeErrorResponse(error, requestId);
  }
}

export async function POST(request: Request) {
  const requestId = getRequestId(request);
  try {
    const actor = requireEmployeeRouteActor(await getActor(), requestId);
    const body = await readEmployeeJsonBody(request);
    const idempotencyKey = requireEmployeeIdempotencyKey(request, body);
    const input = stripClientRequestId(body);
    const created = await createEmployee(actor, input as CreateEmployeeInput, {
      idempotencyKey,
      scopeKey: "POST /api/v1/employees",
    });
    return employeeJsonResponse({ data: created }, requestId, 201);
  } catch (error) {
    return employeeErrorResponse(error, requestId);
  }
}
