import { getActor } from "@/lib/identity/actor";
import { getRequestId } from "@/lib/platform/errors";
import { startWorkflow } from "@/lib/workflow";
import {
  readWorkflowJsonBody,
  requireWorkflowIdempotencyKey,
  requireWorkflowRouteActor,
  workflowErrorResponse,
  workflowJsonResponse,
} from "@/lib/workflow/http";
export const dynamic = "force-dynamic";
export async function POST(request: Request) {
  const requestId = getRequestId(request);
  try {
    const actor = requireWorkflowRouteActor(await getActor(), requestId);
    const body = await readWorkflowJsonBody(request);
    const idempotencyKey = requireWorkflowIdempotencyKey(request, body);
    const started = await startWorkflow(
      actor,
      {
        type: typeof body.type === "string" ? body.type : "",
        entityType: typeof body.entityType === "string" ? body.entityType : "",
        entityId: typeof body.entityId === "string" ? body.entityId : "",
        payload: body.payload,
        companyId:
          typeof body.companyId === "string"
            ? body.companyId
            : body.companyId === null
              ? null
              : undefined,
      },
      {
        idempotencyKey,
        scopeKey: "POST /api/v1/workflows",
        enforceLeaveGate: true,
      },
    );
    return workflowJsonResponse({ data: started }, requestId, 201);
  } catch (error) {
    return workflowErrorResponse(error, requestId);
  }
}
