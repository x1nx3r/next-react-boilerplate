import { createHash } from "node:crypto";
import { domainError } from "@/lib/platform/errors";

const ALLOWED_MIME_TYPES = new Set(["image/png", "image/jpeg"]);
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

export type ProfilePhotoFileInput = {
  fileName: string;
  mimeType: string;
  bytes: Uint8Array;
};

export type ValidatedProfilePhotoFile = {
  fileName: string;
  mimeType: "image/png" | "image/jpeg";
  bytes: Uint8Array;
  sizeBytes: number;
  checksumSha256: string;
};

function detectImageMime(bytes: Uint8Array): "image/png" | "image/jpeg" | null {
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

export function sanitizeProfilePhotoFileName(
  fileName: string,
  mimeType: "image/png" | "image/jpeg",
): string {
  const base = String(fileName ?? "")
    .replace(/\\/g, "/")
    .split("/")
    .pop();
  const cleaned = (base ?? "")
    .normalize("NFKC")
    .replace(/[^A-Za-z0-9._-]+/g, "_")
    .replace(/^\.+/, "")
    .slice(0, 120);
  if (cleaned.length > 0) return cleaned;
  return mimeType === "image/png" ? "profile-photo.png" : "profile-photo.jpg";
}

export function validateProfilePhotoFile(
  input: ProfilePhotoFileInput,
  maxBytes: number,
): ValidatedProfilePhotoFile {
  if (!input || typeof input !== "object") {
    throw domainError("VALIDATION_FAILED", { file: "file_required" });
  }
  if (!(input.bytes instanceof Uint8Array) || input.bytes.byteLength === 0) {
    throw domainError("VALIDATION_FAILED", { file: "file_required" });
  }
  if (!Number.isFinite(maxBytes) || maxBytes <= 0) {
    throw domainError("VALIDATION_FAILED", { file: "file_too_large" });
  }
  if (input.bytes.byteLength > maxBytes) {
    throw domainError("VALIDATION_FAILED", { file: "file_too_large" });
  }
  const claimedMime = normalizeClaimedMime(input.mimeType);
  if (claimedMime && !ALLOWED_MIME_TYPES.has(claimedMime)) {
    throw domainError("VALIDATION_FAILED", { file: "invalid_image" });
  }
  const detectedMime = detectImageMime(input.bytes);
  if (!detectedMime) {
    throw domainError("VALIDATION_FAILED", { file: "invalid_image" });
  }
  if (claimedMime && claimedMime !== detectedMime) {
    throw domainError("VALIDATION_FAILED", { file: "invalid_image" });
  }
  const bytes = new Uint8Array(input.bytes);
  return {
    fileName: sanitizeProfilePhotoFileName(input.fileName, detectedMime),
    mimeType: detectedMime,
    bytes,
    sizeBytes: bytes.byteLength,
    checksumSha256: createHash("sha256").update(bytes).digest("hex"),
  };
}
