import { getActor } from "@/lib/identity/actor";
import { getRequestId } from "@/lib/platform/errors";
import { endDelegation } from "@/lib/workflow";
import {
  readWorkflowJsonBody,
  requireWorkflowRouteActor,
  runIdempotentWorkflowRoute,
  workflowErrorResponse,
  workflowJsonResponse,
} from "@/lib/workflow/http";
export const dynamic = "force-dynamic";
export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = requireWorkflowRouteActor(await getActor(), requestId);
    const { id } = await context.params;
    const body = await readWorkflowJsonBody(request);
    const result = await runIdempotentWorkflowRoute(
      actor,
      request,
      body,
      `DELETE /api/v1/delegations/${id}`,
      async (tx) => endDelegation(actor, id, tx),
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
