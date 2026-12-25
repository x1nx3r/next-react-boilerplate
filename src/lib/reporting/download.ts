import { createHmac, timingSafeEqual } from "node:crypto";
import { DomainError, domainError } from "@/lib/platform/errors";
export const EXPORT_DOWNLOAD_TOKEN_TTL_SECONDS = 300;
export type ExportDownloadTokenPayload = {
  type: "export";
  exportJobId: string;
  userId: string;
  tenantId: string;
  expiresAt: string;
};
function getSigningSecret(): string | null {
  const secret = process.env.BETTER_AUTH_SECRET;
  return typeof secret === "string" && secret.length > 0 ? secret : null;
}
function signEncodedPayload(encodedPayload: string, secret: string): string {
  return createHmac("sha256", secret)
    .update(encodedPayload)
    .digest("base64url");
}
function invalidToken(): DomainError {
  const error = new DomainError(
    "UNAUTHORIZED",
    undefined,
    "Download token is invalid.",
  );
  (error as { httpStatus: number }).httpStatus = 401;
  return error;
}
export function signExportDownloadToken(
  payload: ExportDownloadTokenPayload,
): string {
  const secret = getSigningSecret();
  if (!secret) {
    throw domainError(
      "INTERNAL_ERROR",
      undefined,
      "BETTER_AUTH_SECRET is not configured.",
    );
  }
  const encodedPayload = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url",
  );
  const signature = signEncodedPayload(encodedPayload, secret);
  return `${encodedPayload}.${signature}`;
}
export function isExportDownloadTokenCandidate(token: string): boolean {
  if (typeof token !== "string") return false;
  const parts = token.split(".");
  if (parts.length !== 2 || !parts[0]) return false;
  try {
    const parsed = JSON.parse(
      Buffer.from(parts[0], "base64url").toString("utf8"),
    ) as Record<string, unknown>;
    return (
      parsed.type === "export" &&
      typeof parsed.exportJobId === "string" &&
      parsed.exportJobId.length > 0
    );
  } catch {
    return false;
  }
}
export function verifyExportDownloadToken(
  token: string,
  now: Date = new Date(),
): ExportDownloadTokenPayload {
  const secret = getSigningSecret();
  if (!secret) throw invalidToken();
  if (typeof token !== "string") throw invalidToken();
  const parts = token.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) throw invalidToken();
  const [encodedPayload, signature] = parts;
  const expected = signEncodedPayload(encodedPayload, secret);
  const providedBuffer = Buffer.from(signature, "utf8");
  const expectedBuffer = Buffer.from(expected, "utf8");
  if (
    providedBuffer.length !== expectedBuffer.length ||
    !timingSafeEqual(providedBuffer, expectedBuffer)
  ) {
    throw invalidToken();
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(
      Buffer.from(encodedPayload, "base64url").toString("utf8"),
    );
  } catch {
    throw invalidToken();
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw invalidToken();
  }
  const record = parsed as Record<string, unknown>;
  if (
    record.type !== "export" ||
    typeof record.exportJobId !== "string" ||
    record.exportJobId.length === 0 ||
    typeof record.userId !== "string" ||
    record.userId.length === 0 ||
    typeof record.tenantId !== "string" ||
    record.tenantId.length === 0 ||
    typeof record.expiresAt !== "string"
  ) {
    throw invalidToken();
  }
  const expiresAtMs = Date.parse(record.expiresAt);
  if (!Number.isFinite(expiresAtMs)) throw invalidToken();
  if (expiresAtMs <= now.getTime()) {
    const error = new DomainError(
      "URL_EXPIRED",
      undefined,
      "Download link has expired.",
    );
    (error as { httpStatus: number }).httpStatus = 403;
    throw error;
  }
  return {
    type: "export",
    exportJobId: record.exportJobId,
    userId: record.userId,
    tenantId: record.tenantId,
    expiresAt: record.expiresAt,
  };
}
