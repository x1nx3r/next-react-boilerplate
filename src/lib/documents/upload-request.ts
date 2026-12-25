import { domainError } from "@/lib/platform/errors";
import { readJsonBody } from "@/lib/documents/http";

export type ParsedUploadRequest = {
  fileName: string;
  mimeType: string;
  bytes: Uint8Array;
  documentTypeCode?: string;
  entityType?: string;
  entityId?: string;
  title?: string;
  companyId?: string;
  clientRequestId?: string;
};

function optionalString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim().length > 0
    ? value.trim()
    : undefined;
}

function decodeBase64(input: string): Uint8Array {
  const stripped = input.includes(",")
    ? input.slice(input.indexOf(",") + 1)
    : input;
  const compact = stripped.replace(/\s+/g, "");
  if (compact.length === 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(compact)) {
    throw domainError("VALIDATION_FAILED", { bytesBase64: "invalid_base64" });
  }
  const bytes = Buffer.from(compact, "base64");
  if (bytes.length === 0) {
    throw domainError("VALIDATION_FAILED", { bytesBase64: "invalid_base64" });
  }
  return new Uint8Array(bytes);
}

/** Accepts multipart/form-data (`file` field) or a JSON body with base64. */
export async function parseUploadRequest(
  request: Request,
): Promise<ParsedUploadRequest> {
  const contentType = (request.headers.get("content-type") ?? "").toLowerCase();
  if (contentType.includes("multipart/form-data")) {
    let form: FormData;
    try {
      form = await request.formData();
    } catch {
      throw domainError("VALIDATION_FAILED", { body: "invalid_multipart" });
    }
    const entry = form.get("file");
    if (!entry || typeof entry === "string") {
      throw domainError("VALIDATION_FAILED", { file: "file_required" });
    }
    const blob = entry as Blob & { name?: string };
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const explicitMimeType = optionalString(form.get("mimeType"));
    const blobMimeType = typeof blob.type === "string" ? blob.type : "";
    return {
      fileName: typeof blob.name === "string" ? blob.name : "",
      mimeType: explicitMimeType ?? blobMimeType,
      bytes,
      documentTypeCode: optionalString(form.get("documentTypeCode")),
      entityType: optionalString(form.get("entityType")),
      entityId: optionalString(form.get("entityId")),
      title: optionalString(form.get("title")),
      companyId: optionalString(form.get("companyId")),
      clientRequestId: optionalString(form.get("client_request_id")),
    };
  }
  const body = await readJsonBody(request);
  const base64 =
    typeof body.bytesBase64 === "string"
      ? body.bytesBase64
      : typeof body.contentBase64 === "string"
        ? body.contentBase64
        : null;
  if (!base64) {
    throw domainError("VALIDATION_FAILED", {
      bytesBase64: "must_not_be_empty",
    });
  }
  return {
    fileName: optionalString(body.fileName) ?? "",
    mimeType: optionalString(body.mimeType) ?? "",
    bytes: decodeBase64(base64),
    documentTypeCode: optionalString(body.documentTypeCode),
    entityType: optionalString(body.entityType),
    entityId: optionalString(body.entityId),
    title: optionalString(body.title),
    companyId: optionalString(body.companyId),
    clientRequestId: optionalString(body.client_request_id),
  };
}
