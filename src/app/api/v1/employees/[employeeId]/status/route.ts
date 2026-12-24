import { getActor } from "@/lib/identity/actor";
import {
  errorResponse,
  jsonResponse,
  readJsonBody,
  requireRouteActor,
} from "@/lib/documents/http";
import { stripClientRequestId } from "@/lib/onboarding/http";
import {
  changeEmploymentStatus,
  type ChangeEmploymentStatusInput,
} from "@/lib/people/employment-status";
import { requireIdempotencyKey } from "@/lib/people/org-schemas";
import { getPlatformPrisma } from "@/lib/platform/db";
import { getRequestId } from "@/lib/platform/errors";
import { hashRequest, withIdempotency } from "@/lib/platform/idempotency";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ employeeId: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = { ...requireRouteActor(await getActor()), requestId };
    const { employeeId } = await context.params;
    const body = await readJsonBody(request);
    const key = requireIdempotencyKey(request, body);
    const input = stripClientRequestId(body);
    const result = await withIdempotency(
      getPlatformPrisma(),
      {
        tenantId: actor.tenantId,
        scopeKey: `POST /api/v1/employees/${employeeId}/status`,
        key,
        requestHash: hashRequest(body),
      },
      async (tx) => {
        const changed = await changeEmploymentStatus(
          actor,
          employeeId,
          input as ChangeEmploymentStatusInput,
          tx,
        );
        return { status: 200, body: { data: changed } };
      },
    );
    return jsonResponse(result.body, requestId, result.status);
  } catch (error) {
    return errorResponse(error, requestId);
  }
}
