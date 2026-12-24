import { getActor } from "@/lib/identity/actor";
import {
  errorResponse,
  jsonResponse,
  requireRouteActor,
} from "@/lib/documents/http";
import {
  readOptionalJsonBody,
  stripClientRequestId,
} from "@/lib/onboarding/http";
import { completeOnboardingTask } from "@/lib/onboarding/tasks";
import { requireIdempotencyKey } from "@/lib/people/org-schemas";
import { getPlatformPrisma } from "@/lib/platform/db";
import { getRequestId } from "@/lib/platform/errors";
import { hashRequest, withIdempotency } from "@/lib/platform/idempotency";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ employeeId: string; taskId: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = { ...requireRouteActor(await getActor()), requestId };
    const { employeeId, taskId } = await context.params;
    const body = await readOptionalJsonBody(request);
    const key = requireIdempotencyKey(request, body);
    const input = stripClientRequestId(body);
    const result = await withIdempotency(
      getPlatformPrisma(),
      {
        tenantId: actor.tenantId,
        scopeKey: `POST /api/v1/employees/${employeeId}/onboarding-tasks/${taskId}/complete`,
        key,
        requestHash: hashRequest(body),
      },
      async (tx) => {
        const task = await completeOnboardingTask(
          actor,
          employeeId,
          taskId,
          input,
          tx,
        );
        return { status: 200, body: { data: task } };
      },
    );
    return jsonResponse(result.body, requestId, result.status);
  } catch (error) {
    return errorResponse(error, requestId);
  }
}
