import { getActor } from "@/lib/identity/actor";
import {
  employeeErrorResponse,
  employeeJsonResponse,
  readEmployeeJsonBody,
  requireEmployeeIdempotencyKey,
  requireEmployeeRouteActor,
  stripClientRequestId,
} from "@/lib/people/employee-http";
import {
  listEmployeeCodeTemplates,
  upsertEmployeeCodeTemplate,
  type UpsertEmployeeCodeTemplateInput,
} from "@/lib/people/numbering";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError, getRequestId } from "@/lib/platform/errors";
import { hashRequest, withIdempotency } from "@/lib/platform/idempotency";

export const dynamic = "force-dynamic";

function parseBoolean(value: string | null): boolean | undefined {
  if (value === null || value.trim() === "") return undefined;
  if (value === "true") return true;
  if (value === "false") return false;
  throw domainError("VALIDATION_FAILED", { active: "invalid_boolean" });
}

export async function GET(request: Request) {
  const requestId = getRequestId(request);
  try {
    const actor = requireEmployeeRouteActor(await getActor(), requestId);
    const url = new URL(request.url);
    const active = parseBoolean(url.searchParams.get("active"));
    const templates = await listEmployeeCodeTemplates(actor, {
      active: active ?? true,
    });
    return employeeJsonResponse(
      { data: templates, nextCursor: null },
      requestId,
    );
  } catch (error) {
    return employeeErrorResponse(error, requestId);
  }
}

export async function PUT(request: Request) {
  const requestId = getRequestId(request);
  try {
    const actor = requireEmployeeRouteActor(await getActor(), requestId);
    const body = await readEmployeeJsonBody(request);
    const key = requireEmployeeIdempotencyKey(request, body);
    const input = stripClientRequestId(body);
    const result = await withIdempotency(
      getPlatformPrisma(),
      {
        tenantId: actor.tenantId,
        scopeKey: "PUT /api/v1/employee-code-templates",
        key,
        requestHash: hashRequest({ actorUserId: actor.userId, body }),
      },
      async (tx) => {
        const template = await upsertEmployeeCodeTemplate(
          actor,
          input as UpsertEmployeeCodeTemplateInput,
          tx,
        );
        return { status: 200, body: { data: template } };
      },
    );
    return employeeJsonResponse(result.body, requestId, result.status);
  } catch (error) {
    return employeeErrorResponse(error, requestId);
  }
}
