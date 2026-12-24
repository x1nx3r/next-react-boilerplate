import { getActor } from "@/lib/identity/actor";
import {
  errorResponse,
  jsonResponse,
  requireRouteActor,
} from "@/lib/documents/http";
import { readOptionalJsonBody } from "@/lib/onboarding/http";
import {
  generateOnboardingTasks,
  listOnboardingTasks,
} from "@/lib/onboarding/tasks";
import { requireIdempotencyKey } from "@/lib/people/org-schemas";
import { getPlatformPrisma } from "@/lib/platform/db";
import { getRequestId } from "@/lib/platform/errors";
import { hashRequest, withIdempotency } from "@/lib/platform/idempotency";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ employeeId: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = { ...requireRouteActor(await getActor()), requestId };
    const { employeeId } = await context.params;
    const tasks = await listOnboardingTasks(actor, employeeId);
    return jsonResponse({ data: tasks, nextCursor: null }, requestId);
  } catch (error) {
    return errorResponse(error, requestId);
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ employeeId: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = { ...requireRouteActor(await getActor()), requestId };
    const { employeeId } = await context.params;
    const body = await readOptionalJsonBody(request);
    const key = requireIdempotencyKey(request, body);
    const result = await withIdempotency(
      getPlatformPrisma(),
      {
        tenantId: actor.tenantId,
        scopeKey: `POST /api/v1/employees/${employeeId}/onboarding-tasks`,
        key,
        requestHash: hashRequest(body),
      },
      async (tx) => {
        const generated = await generateOnboardingTasks(actor, employeeId, tx);
        return { status: 200, body: { data: generated } };
      },
    );
    return jsonResponse(result.body, requestId, result.status);
  } catch (error) {
    return errorResponse(error, requestId);
  }
}
