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
import { changeManager } from "@/lib/people/assignments";
import {
  changeManagerRequestSchema,
  parseWithSchema,
  requireIdempotencyKey,
} from "@/lib/people/org-schemas";
export const dynamic = "force-dynamic";
export async function POST(request: Request) {
  const requestId = getRequestId(request);
  try {
    const actor = {
      ...requireRouteActor(await getActor()),
      requestId,
    };
    requirePermission(actor, "hris.assignment.manage", {
      tenantId: actor.tenantId,
    });
    const body = await readJsonBody(request);
    const key = requireIdempotencyKey(request, body);
    const input = parseWithSchema(changeManagerRequestSchema, body);
    const { employeeId, ...payload } = input;
    const result = await withIdempotency(
      getPlatformPrisma(),
      {
        tenantId: actor.tenantId,
        scopeKey: "POST /api/v1/reporting-assignments/change-manager",
        key,
        requestHash: hashRequest(body),
      },
      async (tx) => {
        const assignment = await changeManager(actor, employeeId, payload, tx);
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
