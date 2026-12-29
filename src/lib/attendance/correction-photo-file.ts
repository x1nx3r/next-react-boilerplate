import { createHash } from "node:crypto";
import { attendanceError } from "./schemas";

export const CORRECTION_PHOTO_MAX_UPLOAD_MB = 10;
export const CORRECTION_PHOTO_MIME_TYPES = ["image/jpeg", "image/png"] as const;
export type CorrectionPhotoMimeType =
  (typeof CORRECTION_PHOTO_MIME_TYPES)[number];

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

export type CorrectionPhotoFileInput = {
  fileName: string;
  mimeType: string;
  bytes: Uint8Array | Buffer;
};

export type ValidatedCorrectionPhotoFile = {
  fileName: string;
  mimeType: CorrectionPhotoMimeType;
  bytes: Uint8Array;
  sizeBytes: number;
  checksumSha256: string;
};

function detectPhotoMime(bytes: Uint8Array): CorrectionPhotoMimeType | null {
  if (bytes.length >= PNG_SIGNATURE.length) {
    let matches = true;
    for (let index = 0; index < PNG_SIGNATURE.length; index += 1) {
      if (bytes[index] !== PNG_SIGNATURE[index]) {
        matches = false;
        break;
      }
    }
    if (matches) return "image/png";
  }
  if (
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  ) {
    return "image/jpeg";
  }
  return null;
}

function normalizeClaimedMime(mimeType: string): string {
  const normalized =
    typeof mimeType === "string" ? mimeType.trim().toLowerCase() : "";
  return normalized === "image/jpg" ? "image/jpeg" : normalized;
}

export function sanitizeCorrectionPhotoFileName(
  fileName: string,
  mimeType: CorrectionPhotoMimeType,
): string {
  const base = String(fileName ?? "")
    .replace(/\\/g, "/")
    .split("/")
    .pop();
  const cleaned = (base ?? "")
    .normalize("NFKC")
    .replace(/[^A-Za-z0-9._-]+/g, "_")
    .replace(/^\.+/, "")
    .slice(0, 160);
  if (cleaned.length > 0) return cleaned;
  return mimeType === "image/png"
    ? "correction-photo.png"
    : "correction-photo.jpg";
}

export function validateCorrectionPhotoFile(
  input: CorrectionPhotoFileInput,
  maxBytes: number,
): ValidatedCorrectionPhotoFile {
  if (
    !input ||
    typeof input !== "object" ||
    !(input.bytes instanceof Uint8Array) ||
    input.bytes.byteLength === 0
  ) {
    throw attendanceError("CORRECTION_PHOTO_REQUIRED", 422, {
      file: "file_required",
    });
  }
  if (!Number.isFinite(maxBytes) || maxBytes <= 0) {
    throw attendanceError("CORRECTION_PHOTO_TOO_LARGE", 422, {
      file: "file_too_large",
    });
  }
  if (input.bytes.byteLength > maxBytes) {
    throw attendanceError("CORRECTION_PHOTO_TOO_LARGE", 422, {
      file: "file_too_large",
    });
  }
  const claimedMime = normalizeClaimedMime(input.mimeType);
  if (
    claimedMime &&
    claimedMime !== "image/jpeg" &&
    claimedMime !== "image/png"
  ) {
    throw attendanceError("CORRECTION_PHOTO_INVALID", 422, {
      file: "invalid_image",
    });
  }
  const detectedMime = detectPhotoMime(input.bytes);
  if (!detectedMime) {
    throw attendanceError("CORRECTION_PHOTO_INVALID", 422, {
      file: "invalid_image",
    });
  }
  if (claimedMime && claimedMime !== detectedMime) {
    throw attendanceError("CORRECTION_PHOTO_INVALID", 422, {
      file: "invalid_image",
    });
  }
  const bytes = new Uint8Array(input.bytes);
  return {
    fileName: sanitizeCorrectionPhotoFileName(input.fileName, detectedMime),
    mimeType: detectedMime,
    bytes,
    sizeBytes: bytes.byteLength,
    checksumSha256: createHash("sha256").update(bytes).digest("hex"),
  };
}
