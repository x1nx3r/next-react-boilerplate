import { getActor } from "@/lib/identity/actor";
import {
  errorResponse,
  jsonResponse,
  readJsonBody,
  requireRouteActor,
} from "@/lib/documents/http";
import {
  archiveOnboardingTemplate,
  getOnboardingTemplate,
  upsertOnboardingTemplate,
} from "@/lib/onboarding/templates";
import {
  readOptionalJsonBody,
  stripClientRequestId,
} from "@/lib/onboarding/http";
import { requireIdempotencyKey } from "@/lib/people/org-schemas";
import { getPlatformPrisma } from "@/lib/platform/db";
import { getRequestId } from "@/lib/platform/errors";
import { hashRequest, withIdempotency } from "@/lib/platform/idempotency";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ templateId: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = { ...requireRouteActor(await getActor()), requestId };
    const { templateId } = await context.params;
    const template = await getOnboardingTemplate(actor, templateId);
    return jsonResponse({ data: template }, requestId);
  } catch (error) {
    return errorResponse(error, requestId);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ templateId: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = { ...requireRouteActor(await getActor()), requestId };
    const { templateId } = await context.params;
    const body = await readJsonBody(request);
    const key = requireIdempotencyKey(request, body);
    const input = { ...stripClientRequestId(body), templateId };
    const result = await withIdempotency(
      getPlatformPrisma(),
      {
        tenantId: actor.tenantId,
        scopeKey: `PATCH /api/v1/onboarding-templates/${templateId}`,
        key,
        requestHash: hashRequest(body),
      },
      async (tx) => {
        const template = await upsertOnboardingTemplate(actor, input, tx);
        return { status: 200, body: { data: template } };
      },
    );
    return jsonResponse(result.body, requestId, result.status);
  } catch (error) {
    return errorResponse(error, requestId);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ templateId: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = { ...requireRouteActor(await getActor()), requestId };
    const { templateId } = await context.params;
    const body = await readOptionalJsonBody(request);
    const key = requireIdempotencyKey(request, body);
    const result = await withIdempotency(
      getPlatformPrisma(),
      {
        tenantId: actor.tenantId,
        scopeKey: `DELETE /api/v1/onboarding-templates/${templateId}`,
        key,
        requestHash: hashRequest({ templateId, body }),
      },
      async (tx) => {
        const template = await archiveOnboardingTemplate(actor, templateId, tx);
        return { status: 200, body: { data: template } };
      },
    );
    return jsonResponse(result.body, requestId, result.status);
  } catch (error) {
    return errorResponse(error, requestId);
  }
}
