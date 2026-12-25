import { getActor } from "@/lib/identity/actor";
import { listTemplates, upsertTemplate } from "@/lib/notifications/templates";
import {
  errorResponse,
  jsonResponse,
  readJsonBody,
  requireRouteActor,
} from "@/lib/documents/http";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError, getRequestId } from "@/lib/platform/errors";
import {
  hashRequest,
  requireMutationIdempotencyKey,
  withIdempotency,
} from "@/lib/platform/idempotency";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const requestId = getRequestId(request);
  try {
    const actor = {
      ...requireRouteActor(await getActor()),
      requestId,
    };
    const url = new URL(request.url);
    const channelParam = url.searchParams.get("channel");
    const channel =
      channelParam === "IN_APP" || channelParam === "EMAIL"
        ? channelParam
        : undefined;
    if (channelParam && !channel) {
      throw domainError("VALIDATION_FAILED", { channel: "not_allowed" });
    }
    const activeParam = url.searchParams.get("active");
    const templates = await listTemplates(actor, {
      code: url.searchParams.get("code") ?? undefined,
      channel,
      locale: url.searchParams.get("locale") ?? undefined,
      active:
        activeParam === "true"
          ? true
          : activeParam === "false"
            ? false
            : undefined,
    });
    return jsonResponse({ data: templates }, requestId);
  } catch (error) {
    return errorResponse(error, requestId);
  }
}

export async function POST(request: Request) {
  const requestId = getRequestId(request);
  try {
    const actor = {
      ...requireRouteActor(await getActor()),
      requestId,
    };
    const body = await readJsonBody(request);
    const idempotencyKey = requireMutationIdempotencyKey(request, body);
    const payload = { ...body };
    delete payload.client_request_id;
    const templateFields: Record<string, string> = {};
    if (typeof payload.code !== "string" || payload.code.length === 0) {
      templateFields.code = "must_not_be_empty";
    }
    if (typeof payload.body !== "string" || payload.body.length === 0) {
      templateFields.body = "must_not_be_empty";
    }
    if (Object.keys(templateFields).length > 0) {
      throw domainError("VALIDATION_FAILED", templateFields);
    }
    const codeInput = payload.code as string;
    const bodyInput = payload.body as string;
    if (
      payload.subject !== undefined &&
      payload.subject !== null &&
      typeof payload.subject !== "string"
    ) {
      throw domainError("VALIDATION_FAILED", { subject: "must_be_a_string" });
    }
    if (
      payload.mandatory !== undefined &&
      typeof payload.mandatory !== "boolean"
    ) {
      throw domainError("VALIDATION_FAILED", {
        mandatory: "must_be_a_boolean",
      });
    }
    if (payload.active !== undefined && typeof payload.active !== "boolean") {
      throw domainError("VALIDATION_FAILED", { active: "must_be_a_boolean" });
    }
    const templateInput = {
      code: codeInput,
      channel: (typeof payload.channel === "string" ? payload.channel : "") as
        "IN_APP" | "EMAIL",
      locale: typeof payload.locale === "string" ? payload.locale : "",
      subject:
        typeof payload.subject === "string" || payload.subject === null
          ? payload.subject
          : null,
      body: bodyInput,
      mandatory:
        typeof payload.mandatory === "boolean" ? payload.mandatory : undefined,
      active: typeof payload.active === "boolean" ? payload.active : undefined,
    };
    const result = await withIdempotency(
      getPlatformPrisma(),
      {
        tenantId: actor.tenantId,
        scopeKey: "POST /api/v1/notification-templates",
        key: idempotencyKey,
        requestHash: hashRequest({
          actorUserId: actor.userId,
          payload,
        }),
      },
      async (tx) => ({
        status: 201,
        body: { data: await upsertTemplate(actor, templateInput, tx) },
      }),
    );
    return jsonResponse(result.body, requestId, result.status);
  } catch (error) {
    return errorResponse(error, requestId);
  }
}
