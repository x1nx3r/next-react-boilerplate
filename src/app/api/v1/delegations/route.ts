import { getActor } from "@/lib/identity/actor";
import { getRequestId } from "@/lib/platform/errors";
import { createDelegation } from "@/lib/workflow";
import {
  readWorkflowJsonBody,
  requireWorkflowRouteActor,
  runIdempotentWorkflowRoute,
  workflowErrorResponse,
  workflowJsonResponse,
} from "@/lib/workflow/http";
export const dynamic = "force-dynamic";
export async function POST(request: Request) {
  const requestId = getRequestId(request);
  try {
    const actor = requireWorkflowRouteActor(await getActor(), requestId);
    const body = await readWorkflowJsonBody(request);
    const result = await runIdempotentWorkflowRoute(
      actor,
      request,
      body,
      "POST /api/v1/delegations",
      async (tx) =>
        createDelegation(
          actor,
          {
            delegateUserId: body.delegateUserId as string,
            startsAt: body.startsAt as string | Date,
            endsAt: body.endsAt as string | Date,
            reason: body.reason as string,
          },
          tx,
        ),
      201,
    );
    return workflowJsonResponse(
      { data: result.body },
      requestId,
      result.status,
    );
  } catch (error) {
    return workflowErrorResponse(error, requestId);
  }
}
