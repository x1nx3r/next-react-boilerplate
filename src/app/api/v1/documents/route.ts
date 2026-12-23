import { getActor } from "@/lib/identity/actor";
import { createDocument, listDocuments } from "@/lib/documents/documents";
import {
  errorResponse,
  jsonResponse,
  requireRouteActor,
} from "@/lib/documents/http";
import { parseUploadRequest } from "@/lib/documents/upload-request";
import { domainError, getRequestId } from "@/lib/platform/errors";

export const dynamic = "force-dynamic";

function parseLimit(value: string | null): number | undefined {
  if (!value || !/^\d+$/.test(value)) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
}

export async function GET(request: Request) {
  const requestId = getRequestId(request);
  try {
    const actor = {
      ...requireRouteActor(await getActor()),
      requestId,
    };
    const url = new URL(request.url);
    const companyIdParam = url.searchParams.get("companyId");
    const result = await listDocuments(actor, {
      entityType: url.searchParams.get("entityType") ?? undefined,
      entityId: url.searchParams.get("entityId") ?? undefined,
      companyId: companyIdParam ? companyIdParam : undefined,
      documentTypeCode: url.searchParams.get("documentTypeCode") ?? undefined,
      includeArchived:
        url.searchParams.get("includeArchived") === "false" ? false : undefined,
      limit: parseLimit(url.searchParams.get("limit")),
      cursor: url.searchParams.get("cursor") ?? undefined,
    });
    return jsonResponse(
      { data: result.data, nextCursor: result.nextCursor },
      requestId,
    );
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
    const upload = await parseUploadRequest(request);
    const uploadFields: Record<string, string> = {};
    if (!upload.documentTypeCode) {
      uploadFields.documentTypeCode = "must_not_be_empty";
    }
    if (!upload.entityType) uploadFields.entityType = "must_not_be_empty";
    if (!upload.entityId) uploadFields.entityId = "must_not_be_empty";
    if (Object.keys(uploadFields).length > 0) {
      throw domainError("VALIDATION_FAILED", uploadFields);
    }
    const documentTypeCode = upload.documentTypeCode as string;
    const entityType = upload.entityType as string;
    const entityId = upload.entityId as string;
    const document = await createDocument(actor, {
      documentTypeCode,
      entityType,
      entityId,
      title: upload.title ?? null,
      companyId: upload.companyId ?? null,
      fileName: upload.fileName,
      mimeType: upload.mimeType,
      bytes: upload.bytes,
    });
    return jsonResponse({ data: document }, requestId, 201);
  } catch (error) {
    return errorResponse(error, requestId);
  }
}
