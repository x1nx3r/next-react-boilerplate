import { getActor } from "@/lib/identity/actor";
import { getRequestId } from "@/lib/platform/errors";
import { cancelWorkflow } from "@/lib/workflow";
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
  context: { params: Promise<{ instanceId: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = requireWorkflowRouteActor(await getActor(), requestId);
    const { instanceId } = await context.params;
    const body = await readWorkflowJsonBody(request);
    const reason = typeof body.reason === "string" ? body.reason : "";
    const result = await runIdempotentWorkflowRoute(
      actor,
      request,
      body,
      `POST /api/v1/workflows/${instanceId}/cancel`,
      async (tx) =>
        cancelWorkflow(actor, instanceId, reason, {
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
