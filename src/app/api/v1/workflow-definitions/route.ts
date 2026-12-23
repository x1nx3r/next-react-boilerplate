import { getActor } from "@/lib/identity/actor";
import { getRequestId } from "@/lib/platform/errors";
import {
  listWorkflowDefinitions,
  upsertWorkflowDefinition,
} from "@/lib/workflow";
import {
  readWorkflowJsonBody,
  requireWorkflowRouteActor,
  runIdempotentWorkflowRoute,
  workflowErrorResponse,
  workflowJsonResponse,
} from "@/lib/workflow/http";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const requestId = getRequestId(request);
  try {
    const actor = requireWorkflowRouteActor(await getActor(), requestId);
    const definitions = await listWorkflowDefinitions(actor);
    return workflowJsonResponse(
      { data: definitions, nextCursor: null },
      requestId,
    );
  } catch (error) {
    return workflowErrorResponse(error, requestId);
  }
}
export async function POST(request: Request) {
  const requestId = getRequestId(request);
  try {
    const actor = requireWorkflowRouteActor(await getActor(), requestId);
    const body = await readWorkflowJsonBody(request);
    const result = await runIdempotentWorkflowRoute(
      actor,
      request,
      body,
      "POST /api/v1/workflow-definitions",
      async (tx) =>
        upsertWorkflowDefinition(
          actor,
          {
            type: typeof body.type === "string" ? body.type : "",
            config: body.config,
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
