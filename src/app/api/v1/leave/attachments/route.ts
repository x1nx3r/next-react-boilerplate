import { createHash } from "node:crypto";
import { getActor } from "@/lib/identity/actor";
import { uploadOwnLeaveAttachment } from "@/lib/attendance/leave-attachments";
import {
  leaveErrorResponse,
  leaveJsonResponse,
  requireLeaveRouteActor,
} from "@/lib/attendance/leave-http";
import { domainError, getRequestId } from "@/lib/platform/errors";
import { getPlatformPrisma } from "@/lib/platform/db";
import { hashRequest, withIdempotency } from "@/lib/platform/idempotency";
import { assertSameOriginRequest } from "@/lib/platform/request-origin";
import { enforceActorRateLimit } from "@/lib/platform/rate-limit";

export const dynamic = "force-dynamic";

// next.config.ts raises experimental.proxyClientMaxBodySize to 11mb so a file
// at the seeded DOCUMENTS.max_upload_mb (10MB) plus multipart overhead reaches
// this handler; this guard rejects oversized bodies before parsing.
const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
const MAX_MULTIPART_OVERHEAD_BYTES = 64 * 1024;

function requireAttachmentIdempotencyKey(
  request: Request,
  body: Record<string, unknown>,
): string {
  assertSameOriginRequest(request);
  const header = request.headers.get("idempotency-key")?.trim();
  const bodyKey =
    typeof body.client_request_id === "string"
      ? body.client_request_id.trim()
      : "";
  const key = header || bodyKey;
  if (!key) {
    throw domainError("VALIDATION_FAILED", {
      idempotencyKey: "required",
      client_request_id: "required",
    });
  }
  return key;
}

export async function POST(request: Request) {
  const requestId = getRequestId(request);
  try {
    const actor = requireLeaveRouteActor(await getActor(), requestId);
    enforceActorRateLimit(actor, "leave:attachments");
    const contentLength = Number(request.headers.get("content-length") ?? "");
    if (
      Number.isFinite(contentLength) &&
      contentLength > MAX_ATTACHMENT_BYTES + MAX_MULTIPART_OVERHEAD_BYTES
    ) {
      throw domainError("VALIDATION_FAILED", { file: "file_too_large" });
    }
    let form: FormData;
    try {
      form = await request.formData();
    } catch {
      throw domainError("VALIDATION_FAILED", { body: "invalid_form_data" });
    }
    const fileNameRaw = form.get("fileName");
    const mimeTypeRaw = form.get("mimeType");
    const clientRequestIdRaw = form.get("client_request_id");
    const fileValue = form.get("file") ?? form.get("attachment");
    const body: Record<string, unknown> = {
      ...(typeof clientRequestIdRaw === "string"
        ? { client_request_id: clientRequestIdRaw }
        : {}),
    };
    const key = requireAttachmentIdempotencyKey(request, body);
    if (!(fileValue instanceof Blob)) {
      throw domainError("VALIDATION_FAILED", { file: "file_required" });
    }
    if (fileValue.size > MAX_ATTACHMENT_BYTES) {
      throw domainError("VALIDATION_FAILED", { file: "file_too_large" });
    }
    const bytes = new Uint8Array(await fileValue.arrayBuffer());
    const fileName =
      typeof fileNameRaw === "string" && fileNameRaw.trim().length > 0
        ? fileNameRaw.trim()
        : typeof (fileValue as File).name === "string"
          ? (fileValue as File).name
          : "attachment";
    const mimeType =
      typeof mimeTypeRaw === "string" && mimeTypeRaw.trim().length > 0
        ? mimeTypeRaw.trim()
        : fileValue.type || "";
    const checksumSha256 = createHash("sha256").update(bytes).digest("hex");
    const requestHash = hashRequest({
      actorUserId: actor.userId,
      body: {
        fileName,
        mimeType,
        sizeBytes: bytes.byteLength,
        checksumSha256,
      },
    });
    const result = await withIdempotency(
      getPlatformPrisma(),
      {
        tenantId: actor.tenantId,
        scopeKey: "POST /api/v1/leave/attachments",
        key,
        requestHash,
      },
      async (tx) => ({
        status: 201,
        body: {
          data: await uploadOwnLeaveAttachment(
            actor,
            { fileName, mimeType, bytes },
            tx,
          ),
        },
      }),
    );
    return leaveJsonResponse(result.body, requestId, result.status);
  } catch (error) {
    return leaveErrorResponse(error, requestId);
  }
}
