import { createHash } from "node:crypto";
import { getActor } from "@/lib/identity/actor";
import { createOwnEmployeeDocument } from "@/lib/documents/documents";
import {
  errorResponse,
  jsonResponse,
  requireRouteActor,
} from "@/lib/documents/http";
import { parseUploadRequest } from "@/lib/documents/upload-request";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError, getRequestId } from "@/lib/platform/errors";
import {
  hashRequest,
  requireMutationIdempotencyKey,
  withIdempotency,
} from "@/lib/platform/idempotency";
import { enforceActorRateLimit } from "@/lib/platform/rate-limit";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const requestId = getRequestId(request);
  try {
    const actor = {
      ...requireRouteActor(await getActor()),
      requestId,
    };
    enforceActorRateLimit(actor, "me:documents:upload");
    const upload = await parseUploadRequest(request);
    const key = requireMutationIdempotencyKey(request, {
      client_request_id: upload.clientRequestId,
    });
    if (!upload.documentTypeCode) {
      throw domainError("VALIDATION_FAILED", {
        documentTypeCode: "must_not_be_empty",
      });
    }
    const documentTypeCode = upload.documentTypeCode;
    const checksumSha256 = createHash("sha256")
      .update(upload.bytes)
      .digest("hex");
    const result = await withIdempotency(
      getPlatformPrisma(),
      {
        tenantId: actor.tenantId,
        scopeKey: "POST /api/v1/me/documents",
        key,
        requestHash: hashRequest({
          actorUserId: actor.userId,
          payload: {
            documentTypeCode,
            title: upload.title ?? null,
            fileName: upload.fileName,
            mimeType: upload.mimeType,
            sizeBytes: upload.bytes.byteLength,
            checksumSha256,
          },
        }),
      },
      async (tx) => ({
        status: 201,
        body: {
          data: await createOwnEmployeeDocument(
            actor,
            {
              documentTypeCode,
              title: upload.title ?? null,
              fileName: upload.fileName,
              mimeType: upload.mimeType,
              bytes: upload.bytes,
            },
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
