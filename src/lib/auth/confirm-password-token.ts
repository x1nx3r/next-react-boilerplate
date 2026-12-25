import { createHmac, timingSafeEqual } from "node:crypto";

export const CONFIRM_PASSWORD_MAX_AGE_SECONDS = 15 * 60;
const CLOCK_SKEW_MS = 60_000;

export function signPasswordConfirmation(
  timestamp: number,
  secret: string,
): string {
  if (!secret) throw new Error("confirmation secret is required");
  const payload = String(Math.trunc(timestamp));
  const signature = createHmac("sha256", secret)
    .update(payload)
    .digest("base64url");
  return `${payload}.${signature}`;
}

/**
 * Verifies an HMAC-signed confirmation timestamp. A bare timestamp or any
 * value signed with another secret is rejected, so a client cannot forge
 * recent password confirmation by writing the cookie itself.
 */
export function verifyPasswordConfirmationToken(
  value: string | null | undefined,
  secret: string | null | undefined,
  now: number = Date.now(),
): boolean {
  if (typeof value !== "string" || !value || typeof secret !== "string") {
    return false;
  }
  if (!secret) return false;
  const parts = value.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) return false;
  const [payload, signature] = parts;
  if (!/^\d{10,16}$/.test(payload)) return false;
  const expected = createHmac("sha256", secret)
    .update(payload)
    .digest("base64url");
  const providedBuffer = Buffer.from(signature, "utf8");
  const expectedBuffer = Buffer.from(expected, "utf8");
  if (
    providedBuffer.length !== expectedBuffer.length ||
    !timingSafeEqual(providedBuffer, expectedBuffer)
  ) {
    return false;
  }
  const timestamp = Number(payload);
  if (!Number.isFinite(timestamp)) return false;
  if (timestamp > now + CLOCK_SKEW_MS) return false;
  return now - timestamp < CONFIRM_PASSWORD_MAX_AGE_SECONDS * 1000;
}
