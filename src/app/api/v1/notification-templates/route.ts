import { getActor } from "@/lib/identity/actor";
import { listTemplates, upsertTemplate } from "@/lib/notifications/templates";
import {
  errorResponse,
  jsonResponse,
  readJsonBody,
  requireRouteActor,
} from "@/lib/documents/http";
import { domainError, getRequestId } from "@/lib/platform/errors";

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
    const templateFields: Record<string, string> = {};
    if (typeof body.code !== "string" || body.code.length === 0) {
      templateFields.code = "must_not_be_empty";
    }
    if (typeof body.body !== "string" || body.body.length === 0) {
      templateFields.body = "must_not_be_empty";
    }
    if (Object.keys(templateFields).length > 0) {
      throw domainError("VALIDATION_FAILED", templateFields);
    }
    const codeInput = body.code as string;
    const bodyInput = body.body as string;
    if (
      body.subject !== undefined &&
      body.subject !== null &&
      typeof body.subject !== "string"
    ) {
      throw domainError("VALIDATION_FAILED", { subject: "must_be_a_string" });
    }
    if (body.mandatory !== undefined && typeof body.mandatory !== "boolean") {
      throw domainError("VALIDATION_FAILED", {
        mandatory: "must_be_a_boolean",
      });
    }
    if (body.active !== undefined && typeof body.active !== "boolean") {
      throw domainError("VALIDATION_FAILED", { active: "must_be_a_boolean" });
    }
    const template = await upsertTemplate(actor, {
      code: codeInput,
      channel: (typeof body.channel === "string" ? body.channel : "") as
        "IN_APP" | "EMAIL",
      locale: typeof body.locale === "string" ? body.locale : "",
      subject:
        typeof body.subject === "string" || body.subject === null
          ? body.subject
          : null,
      body: bodyInput,
      mandatory:
        typeof body.mandatory === "boolean" ? body.mandatory : undefined,
      active: typeof body.active === "boolean" ? body.active : undefined,
    });
    return jsonResponse({ data: template }, requestId, 201);
  } catch (error) {
    return errorResponse(error, requestId);
  }
}
