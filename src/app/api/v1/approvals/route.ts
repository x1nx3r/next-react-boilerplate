import { getActor } from "@/lib/identity/actor";
import { getRequestId } from "@/lib/platform/errors";
import { listMyApprovals } from "@/lib/workflow";
import {
  requireWorkflowRouteActor,
  workflowErrorResponse,
  workflowJsonResponse,
} from "@/lib/workflow/http";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const requestId = getRequestId(request);
  try {
    const actor = requireWorkflowRouteActor(await getActor(), requestId);
    const url = new URL(request.url);
    const status = url.searchParams.get("status") ?? undefined;
    const tasks = await listMyApprovals(actor, { status });
    return workflowJsonResponse({ data: tasks, nextCursor: null }, requestId);
  } catch (error) {
    return workflowErrorResponse(error, requestId);
  }
}
