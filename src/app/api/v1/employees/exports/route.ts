import { getActor } from "@/lib/identity/actor";
import { requirePermission } from "@/lib/identity/authorize";
import {
  employeeErrorResponse,
  employeeJsonResponse,
  readEmployeeJsonBody,
  requireEmployeeIdempotencyKey,
  requireEmployeeRouteActor,
  stripClientRequestId,
} from "@/lib/people/employee-http";
import { listExportJobs, requestEmployeeExport } from "@/lib/people/export";
import { domainError, getRequestId } from "@/lib/platform/errors";
import { enforceActorRateLimit } from "@/lib/platform/rate-limit";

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
    requirePermission(actor, "hris.bulk.export", {
      tenantId: actor.tenantId,
    });
    const url = new URL(request.url);
    const result = await listExportJobs(actor, {
      limit: parseLimit(url.searchParams.get("limit")),
      cursor: url.searchParams.get("cursor") ?? undefined,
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
    requirePermission(actor, "hris.bulk.export", {
      tenantId: actor.tenantId,
    });
    enforceActorRateLimit(actor, "employees:exports");
    const body = await readEmployeeJsonBody(request);
    const idempotencyKey = requireEmployeeIdempotencyKey(request, body);
    const input = stripClientRequestId(body);
    const filters =
      input.filters === undefined
        ? {}
        : (input.filters as Record<string, unknown>);
    if (input.format !== undefined && typeof input.format !== "string") {
      throw domainError("VALIDATION_FAILED", {
        format: "must_be_a_string",
      });
    }
    const format = typeof input.format === "string" ? input.format : "XLSX";
    const jobId = await requestEmployeeExport(actor, filters, format, {
      idempotencyKey,
      scopeKey: "POST /api/v1/employees/exports",
    });
    return employeeJsonResponse(
      { data: { jobId, status: "QUEUED" } },
      requestId,
      201,
    );
  } catch (error) {
    return employeeErrorResponse(error, requestId);
  }
}
