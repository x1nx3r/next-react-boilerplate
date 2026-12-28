import { createHash } from "node:crypto";
import { getActor } from "@/lib/identity/actor";
import {
  updateProfilePhoto,
  resolveProfilePhotoContent,
} from "@/lib/people/profile-photo";
import {
  employeeErrorResponse,
  employeeJsonResponse,
  requireEmployeeRouteActor,
} from "@/lib/people/employee-http";
import { PROFILE_PHOTO_MAX_UPLOAD_MB } from "@/lib/people/profile-photo-url";
import { domainError, getRequestId } from "@/lib/platform/errors";
import { getPlatformPrisma } from "@/lib/platform/db";
import {
  hashRequest,
  requireMutationIdempotencyKey,
  withIdempotency,
} from "@/lib/platform/idempotency";
import { enforceActorRateLimit } from "@/lib/platform/rate-limit";

export const dynamic = "force-dynamic";

const MAX_PROFILE_PHOTO_BYTES = PROFILE_PHOTO_MAX_UPLOAD_MB * 1024 * 1024;
const MAX_MULTIPART_OVERHEAD_BYTES = 64 * 1024;

export async function GET(
  request: Request,
  context: { params: Promise<{ employeeId: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = requireEmployeeRouteActor(await getActor(), requestId);
    const { employeeId } = await context.params;
    const photo = await resolveProfilePhotoContent(actor, employeeId);
    return new Response(new Uint8Array(photo.bytes), {
      status: 200,
      headers: {
        "Content-Type": photo.mimeType,
        "Content-Length": String(photo.bytes.byteLength),
        "Cache-Control": "private, max-age=3600",
        "X-Content-Type-Options": "nosniff",
        "X-Request-Id": requestId,
      },
    });
  } catch (error) {
    return employeeErrorResponse(error, requestId);
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ employeeId: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = requireEmployeeRouteActor(await getActor(), requestId);
    const { employeeId } = await context.params;
    enforceActorRateLimit(actor, "employees:profile-photo");
    const contentLength = Number(request.headers.get("content-length") ?? "");
    if (
      Number.isFinite(contentLength) &&
      contentLength > MAX_PROFILE_PHOTO_BYTES + MAX_MULTIPART_OVERHEAD_BYTES
    ) {
      throw domainError("VALIDATION_FAILED", { file: "file_too_large" });
    }
    let form: FormData;
    try {
      form = await request.formData();
    } catch {
      throw domainError("VALIDATION_FAILED", { body: "invalid_form_data" });
    }
    const clientRequestIdRaw = form.get("client_request_id");
    const body: Record<string, unknown> = {
      ...(typeof clientRequestIdRaw === "string"
        ? { client_request_id: clientRequestIdRaw }
        : {}),
    };
    const key = requireMutationIdempotencyKey(request, body);
    const fileValue = form.get("file") ?? form.get("photo");
    if (!(fileValue instanceof Blob)) {
      throw domainError("VALIDATION_FAILED", { file: "file_required" });
    }
    if (fileValue.size > MAX_PROFILE_PHOTO_BYTES) {
      throw domainError("VALIDATION_FAILED", { file: "file_too_large" });
    }
    const bytes = new Uint8Array(await fileValue.arrayBuffer());
    const fileName =
      typeof (fileValue as File).name === "string"
        ? (fileValue as File).name
        : "profile-photo";
    const mimeType = typeof fileValue.type === "string" ? fileValue.type : "";
    const checksumSha256 = createHash("sha256").update(bytes).digest("hex");
    const requestHash = hashRequest({
      actorUserId: actor.userId,
      employeeId,
      fileName,
      mimeType,
      sizeBytes: bytes.byteLength,
      checksumSha256,
    });
    const result = await withIdempotency(
      getPlatformPrisma(),
      {
        tenantId: actor.tenantId,
        scopeKey: `POST /api/v1/employees/${employeeId}/photo`,
        key,
        requestHash,
      },
      async (tx) => ({
        status: 200,
        body: {
          data: await updateProfilePhoto(
            actor,
            employeeId,
            { fileName, mimeType, bytes },
            tx,
          ),
        },
      }),
    );
    return employeeJsonResponse(result.body, requestId, result.status);
  } catch (error) {
    return employeeErrorResponse(error, requestId);
  }
}
