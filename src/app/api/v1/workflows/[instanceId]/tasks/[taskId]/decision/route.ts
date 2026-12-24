import { getActor } from "@/lib/identity/actor";
import { domainError, getRequestId } from "@/lib/platform/errors";
import { act, type WorkflowAction } from "@/lib/workflow";
import {
  readWorkflowJsonBody,
  requireWorkflowRouteActor,
  runIdempotentWorkflowRoute,
  workflowErrorResponse,
  workflowJsonResponse,
} from "@/lib/workflow/http";
export const dynamic = "force-dynamic";
export async function POST(
  request: Request,
  context: { params: Promise<{ instanceId: string; taskId: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = requireWorkflowRouteActor(await getActor(), requestId);
    const { instanceId, taskId } = await context.params;
    const body = await readWorkflowJsonBody(request);
    if (body.comment !== undefined && typeof body.comment !== "string") {
      throw domainError("VALIDATION_FAILED", {
        comment: "must_be_a_string",
      });
    }
    const comment = typeof body.comment === "string" ? body.comment : undefined;
    const action = (
      typeof body.action === "string" ? body.action : ""
    ) as WorkflowAction;
    const result = await runIdempotentWorkflowRoute(
      actor,
      request,
      body,
      `POST /api/v1/workflows/${instanceId}/tasks/${taskId}/decision`,
      async (tx) =>
        act(actor, taskId, action, comment, {
          instanceId,
          tx,
          enforceLeaveGate: true,
        }),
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
