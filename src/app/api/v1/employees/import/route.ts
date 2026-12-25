import { getActor } from "@/lib/identity/actor";
import { requirePermission } from "@/lib/identity/authorize";
import {
  employeeErrorResponse,
  employeeJsonResponse,
  requireEmployeeRouteActor,
} from "@/lib/people/employee-http";
import { listImportJobs, startEmployeeImport } from "@/lib/people/import";
import { domainError, getRequestId } from "@/lib/platform/errors";
import { assertSameOriginRequest } from "@/lib/platform/request-origin";
import { enforceActorRateLimit } from "@/lib/platform/rate-limit";

export const dynamic = "force-dynamic";

function optionalField(form: FormData, name: string): string | undefined {
  const value = form.get(name);
  return typeof value === "string" && value.trim().length > 0
    ? value.trim()
    : undefined;
}

export async function GET(request: Request) {
  const requestId = getRequestId(request);
  try {
    const actor = requireEmployeeRouteActor(await getActor(), requestId);
    requirePermission(actor, "hris.bulk.import", {
      tenantId: actor.tenantId,
    });
    const url = new URL(request.url);
    const limitParam = url.searchParams.get("limit");
    const limit =
      limitParam && /^\d+$/.test(limitParam) && Number(limitParam) > 0
        ? Number(limitParam)
        : undefined;
    const result = await listImportJobs(actor, {
      limit,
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
    requirePermission(actor, "hris.bulk.import", {
      tenantId: actor.tenantId,
    });
    enforceActorRateLimit(actor, "employees:import");
    assertSameOriginRequest(request);
    const contentType = (
      request.headers.get("content-type") ?? ""
    ).toLowerCase();
    if (!contentType.includes("multipart/form-data")) {
      throw domainError("VALIDATION_FAILED", {
        body: "multipart_form_data_required",
      });
    }
    let form: FormData;
    try {
      form = await request.formData();
    } catch {
      throw domainError("VALIDATION_FAILED", { body: "invalid_multipart" });
    }
    const entry = form.get("file");
    if (!entry || typeof entry === "string") {
      throw domainError("VALIDATION_FAILED", { file: "file_required" });
    }
    const blob = entry as Blob & { name?: string };
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const headerKey = request.headers.get("idempotency-key")?.trim() ?? "";
    const bodyKey =
      optionalField(form, "client_request_id") ??
      optionalField(form, "clientRequestId") ??
      "";
    const idempotencyKey = headerKey || bodyKey;
    if (!idempotencyKey) {
      throw domainError("VALIDATION_FAILED", {
        idempotencyKey: "required",
        client_request_id: "required",
      });
    }
    const mode = optionalField(form, "mode");
    const jobId = await startEmployeeImport(
      actor,
      {
        bytes,
        fileName: typeof blob.name === "string" ? blob.name : undefined,
        mimeType: typeof blob.type === "string" ? blob.type : undefined,
        mode,
        clientRequestId: idempotencyKey,
      },
      { scopeKey: "POST /api/v1/employees/import" },
    );
    return employeeJsonResponse(
      { data: { jobId, status: "QUEUED" } },
      requestId,
      201,
    );
  } catch (error) {
    return employeeErrorResponse(error, requestId);
  }
}
