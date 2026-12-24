import { getActor } from "@/lib/identity/actor";
import {
  errorResponse,
  jsonResponse,
  readJsonBody,
  requireRouteActor,
} from "@/lib/documents/http";
import {
  listOnboardingTemplates,
  upsertOnboardingTemplate,
} from "@/lib/onboarding/templates";
import { stripClientRequestId } from "@/lib/onboarding/http";
import { requireIdempotencyKey } from "@/lib/people/org-schemas";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError, getRequestId } from "@/lib/platform/errors";
import { hashRequest, withIdempotency } from "@/lib/platform/idempotency";

export const dynamic = "force-dynamic";

function parseBoolean(value: string | null): boolean | undefined {
  if (value === null || value.trim() === "") return undefined;
  if (value === "true") return true;
  if (value === "false") return false;
  throw domainError("VALIDATION_FAILED", { active: "invalid_boolean" });
}

export async function GET(request: Request) {
  const requestId = getRequestId(request);
  try {
    const actor = { ...requireRouteActor(await getActor()), requestId };
    const url = new URL(request.url);
    const templates = await listOnboardingTemplates(actor, {
      companyId: url.searchParams.get("companyId") ?? undefined,
      employmentTypeId: url.searchParams.get("employmentTypeId") ?? undefined,
      active: parseBoolean(url.searchParams.get("active")),
      q: url.searchParams.get("q") ?? undefined,
    });
    return jsonResponse({ data: templates, nextCursor: null }, requestId);
  } catch (error) {
    return errorResponse(error, requestId);
  }
}

export async function POST(request: Request) {
  const requestId = getRequestId(request);
  try {
    const actor = { ...requireRouteActor(await getActor()), requestId };
    const body = await readJsonBody(request);
    const key = requireIdempotencyKey(request, body);
    const input = stripClientRequestId(body);
    const result = await withIdempotency(
      getPlatformPrisma(),
      {
        tenantId: actor.tenantId,
        scopeKey: "POST /api/v1/onboarding-templates",
        key,
        requestHash: hashRequest(body),
      },
      async (tx) => {
        const template = await upsertOnboardingTemplate(actor, input, tx);
        return { status: 201, body: { data: template } };
      },
    );
    return jsonResponse(result.body, requestId, result.status);
  } catch (error) {
    return errorResponse(error, requestId);
  }
}
