import { createHash } from "node:crypto";
import { getActor } from "@/lib/identity/actor";
import { uploadOwnCorrectionPhoto } from "@/lib/attendance/correction-attachments";
import {
  attendanceError,
  requireIdempotencyKey,
} from "@/lib/attendance/schemas";
import {
  errorResponse,
  jsonResponse,
  requireRouteActor,
} from "@/lib/documents/http";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError, getRequestId } from "@/lib/platform/errors";
import { hashRequest, withIdempotency } from "@/lib/platform/idempotency";
import { enforceActorRateLimit } from "@/lib/platform/rate-limit";

export const dynamic = "force-dynamic";

// Matches the correction photo upload cap; next.config.ts raises
// proxyClientMaxBodySize to 11mb so a 10MB photo plus multipart overhead can
// reach this handler.
const MAX_PHOTO_BYTES = 10 * 1024 * 1024;
const MAX_MULTIPART_OVERHEAD_BYTES = 64 * 1024;

export async function POST(request: Request) {
  const requestId = getRequestId(request);
  try {
    const actor = {
      ...requireRouteActor(await getActor()),
      requestId,
    };
    enforceActorRateLimit(actor, "attendance:correction-attachments");
    const contentLength = Number(request.headers.get("content-length") ?? "");
    if (
      Number.isFinite(contentLength) &&
      contentLength > MAX_PHOTO_BYTES + MAX_MULTIPART_OVERHEAD_BYTES
    ) {
      throw attendanceError("CORRECTION_PHOTO_TOO_LARGE", 422, {
        file: "file_too_large",
      });
    }
    let form: FormData;
    try {
      form = await request.formData();
    } catch {
      throw domainError("VALIDATION_FAILED", { body: "invalid_form_data" });
    }
    const clientRequestIdRaw = form.get("client_request_id");
    const key = requireIdempotencyKey(request, {
      ...(typeof clientRequestIdRaw === "string"
        ? { client_request_id: clientRequestIdRaw }
        : {}),
    });
    const fileValue = form.get("file") ?? form.get("photo");
    if (!(fileValue instanceof Blob)) {
      throw attendanceError("CORRECTION_PHOTO_REQUIRED", 422, {
        file: "file_required",
      });
    }
    if (fileValue.size > MAX_PHOTO_BYTES) {
      throw attendanceError("CORRECTION_PHOTO_TOO_LARGE", 422, {
        file: "file_too_large",
      });
    }
    const bytes = new Uint8Array(await fileValue.arrayBuffer());
    const fileNameRaw = form.get("fileName");
    const mimeTypeRaw = form.get("mimeType");
    const fileName =
      typeof fileNameRaw === "string" && fileNameRaw.trim().length > 0
        ? fileNameRaw.trim()
        : fileValue instanceof File && fileValue.name
          ? fileValue.name
          : "correction-photo";
    const mimeType =
      typeof mimeTypeRaw === "string" && mimeTypeRaw.trim().length > 0
        ? mimeTypeRaw.trim()
        : fileValue.type || "";
    const checksumSha256 = createHash("sha256").update(bytes).digest("hex");
    const requestHash = hashRequest({
      actorUserId: actor.userId,
      fileName,
      mimeType,
      sizeBytes: bytes.byteLength,
      checksumSha256,
    });
    const result = await withIdempotency(
      getPlatformPrisma(),
      {
        tenantId: actor.tenantId,
        scopeKey: "POST /api/v1/attendance/corrections/attachments",
        key,
        requestHash,
      },
      async (tx) => ({
        status: 201,
        body: {
          data: await uploadOwnCorrectionPhoto(
            actor,
            { fileName, mimeType, bytes },
            tx,
          ),
        },
      }),
    );
    return jsonResponse(result.body, requestId, result.status);
  } catch (error) {
    return errorResponse(error, requestId);
  }
}
