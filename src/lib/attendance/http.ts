import { domainError } from "@/lib/platform/errors";
import { assertSafeJsonObjectKeys } from "@/lib/platform/request-body";

export function parseActiveParam(url: URL): boolean | undefined {
  const value = url.searchParams.get("active");
  if (value === null || value.trim() === "") return undefined;
  if (value === "true") return true;
  if (value === "false") return false;
  throw domainError("VALIDATION_FAILED", { active: "invalid_value" });
}

export function parseOptionalQueryId(
  url: URL,
  name: string,
): string | undefined {
  const value = url.searchParams.get(name)?.trim();
  return value && value.length > 0 ? value : undefined;
}

export function parseOptionalEnum<T extends string>(
  url: URL,
  name: string,
  allowed: readonly T[],
): T | undefined {
  const value = url.searchParams.get(name)?.trim();
  if (!value) return undefined;
  if (!(allowed as readonly string[]).includes(value)) {
    throw domainError("VALIDATION_FAILED", { [name]: "invalid_value" });
  }
  return value as T;
}

export function parseLimitParam(url: URL, max = 200): number | undefined {
  const raw = url.searchParams.get("limit")?.trim();
  if (!raw) return undefined;
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < 1) {
    throw domainError("VALIDATION_FAILED", {
      limit: "must_be_positive_integer",
    });
  }
  return Math.min(parsed, max);
}

export type AttendancePhotoUpload = {
  fileName: string;
  mimeType: string;
  bytes: Uint8Array;
};

export type ParsedAttendanceRequest = {
  body: Record<string, unknown>;
  photo: AttendancePhotoUpload | null;
};

const EMPTY_TO_UNDEFINED_FIELDS = new Set(["siteId", "client_request_id"]);

function coerceMultipartValue(key: string, value: string): unknown {
  if (EMPTY_TO_UNDEFINED_FIELDS.has(key) && value.trim().length === 0) {
    return undefined;
  }
  if (key === "latitude" || key === "longitude" || key === "accuracyM") {
    const trimmed = value.trim();
    if (trimmed.length === 0) return undefined;
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : value;
  }
  if (key === "capturedOffline") {
    if (value === "true") return true;
    if (value === "false") return false;
  }
  return value;
}

async function fileToPhoto(
  value: Blob & { name?: string },
): Promise<AttendancePhotoUpload> {
  const bytes = new Uint8Array(await value.arrayBuffer());
  return {
    fileName: typeof value.name === "string" ? value.name : "attendance-photo",
    mimeType: value.type || "application/octet-stream",
    bytes,
  };
}

/**
 * Reads either a JSON or multipart/form-data attendance punch request. The
 * multipart branch extracts an optional `photo`/`file` upload for the
 * ATTENDANCE_PHOTO document flow.
 */
export async function readAttendanceRequest(
  request: Request,
): Promise<ParsedAttendanceRequest> {
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("multipart/form-data")) {
    const body = await readOptionalJsonBody(request);
    return { body, photo: null };
  }
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    throw domainError("VALIDATION_FAILED", { body: "invalid_form_data" });
  }
  const body: Record<string, unknown> = {};
  let photo: AttendancePhotoUpload | null = null;
  for (const [key, value] of form.entries()) {
    if (typeof value === "string") {
      const coerced = coerceMultipartValue(key, value);
      if (coerced !== undefined) body[key] = coerced;
      continue;
    }
    if (key === "photo" || key === "file") {
      photo = await fileToPhoto(value as Blob & { name?: string });
    }
  }
  return { body, photo };
}

export async function readOptionalJsonBody(
  request: Request,
): Promise<Record<string, unknown>> {
  const text = await request.text();
  if (text.trim().length === 0) return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw domainError("VALIDATION_FAILED", { body: "invalid_json" });
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw domainError("VALIDATION_FAILED", { body: "invalid_json" });
  }
  const record = parsed as Record<string, unknown>;
  assertSafeJsonObjectKeys(record);
  return record;
}
