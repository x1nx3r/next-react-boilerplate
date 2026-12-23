import { getActor } from "@/lib/identity/actor";
import { getRequestId } from "@/lib/platform/errors";
import { getWorkflowInstance } from "@/lib/workflow";
import {
  requireWorkflowRouteActor,
  workflowErrorResponse,
  workflowJsonResponse,
} from "@/lib/workflow/http";
export const dynamic = "force-dynamic";
export async function GET(
  request: Request,
  context: { params: Promise<{ instanceId: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = requireWorkflowRouteActor(await getActor(), requestId);
    const { instanceId } = await context.params;
    const instance = await getWorkflowInstance(actor, instanceId);
    return workflowJsonResponse({ data: instance }, requestId);
  } catch (error) {
    return workflowErrorResponse(error, requestId);
  }
}
