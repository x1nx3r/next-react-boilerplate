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
import { dispatchEvents } from "@/lib/platform/outbox";
import { endReportingAssignment } from "@/lib/people/assignments";
import {
  endReportingAssignmentSchema,
  parseWithSchema,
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
    requirePermission(actor, "hris.assignment.manage", {
      tenantId: actor.tenantId,
    });
    const { id } = await context.params;
    const body = await readJsonBody(request);
    const key = requireIdempotencyKey(request, body);
    const input = parseWithSchema(endReportingAssignmentSchema, body);
    const result = await withIdempotency(
      getPlatformPrisma(),
      {
        tenantId: actor.tenantId,
        scopeKey: `PATCH /api/v1/reporting-assignments/${id}`,
        key,
        requestHash: hashRequest(body),
      },
      async (tx) => {
        const assignment = await endReportingAssignment(actor, id, input, tx);
        return { status: 200, body: { data: assignment } };
      },
    );
    if (!result.replayed) {
      void dispatchEvents().catch(() => undefined);
    }
    return jsonResponse(result.body, requestId, result.status);
  } catch (error) {
    return errorResponse(error, requestId);
  }
}
