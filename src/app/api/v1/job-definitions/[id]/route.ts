import { getActor } from "@/lib/identity/actor";
import { requirePermission } from "@/lib/identity/authorize";
import {
  errorResponse,
  jsonResponse,
  readJsonBody,
  requireRouteActor,
} from "@/lib/documents/http";
import { getPlatformPrisma } from "@/lib/platform/db";
import { getRequestId } from "@/lib/platform/errors";
import { hashRequest, withIdempotency } from "@/lib/platform/idempotency";
import { archiveMasterValue, updateMasterValue } from "@/lib/people/masters";
import {
  parseWithSchema,
  patchMasterValueSchema,
  requireIdempotencyKey,
} from "@/lib/people/org-schemas";
export const dynamic = "force-dynamic";
export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = {
      ...requireRouteActor(await getActor()),
      requestId,
    };
    requirePermission(actor, "hris.master.manage", {
      tenantId: actor.tenantId,
    });
    const { id } = await context.params;
    const body = await readJsonBody(request);
    const key = requireIdempotencyKey(request, body);
    const input = parseWithSchema(patchMasterValueSchema, body);
    const { action, ...patch } = input;
    const result = await withIdempotency(
      getPlatformPrisma(),
      {
        tenantId: actor.tenantId,
        scopeKey: `PATCH /api/v1/job-definitions/${id}`,
        key,
        requestHash: hashRequest(body),
      },
      async (tx) => {
        const value =
          action === "archive" || patch.active === false
            ? await archiveMasterValue(actor, id, tx)
            : await updateMasterValue(actor, id, patch, tx);
        return { status: 200, body: { data: value } };
      },
    );
    return jsonResponse(result.body, requestId, result.status);
  } catch (error) {
    return errorResponse(error, requestId);
  }
}
