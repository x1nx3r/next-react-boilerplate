import { afterEach, describe, expect, it } from "vitest";
import {
  signDownloadToken,
  verifyDownloadToken,
  type DownloadTokenPayload,
} from "@/lib/documents/download";
import { DomainError } from "@/lib/platform/errors";

const previousSecret = process.env.BETTER_AUTH_SECRET;

function restoreSecret() {
  if (previousSecret === undefined) {
    delete process.env.BETTER_AUTH_SECRET;
  } else {
    process.env.BETTER_AUTH_SECRET = previousSecret;
  }
}

async function captureError(fn: () => unknown): Promise<unknown> {
  try {
    await fn();
  } catch (error) {
    return error;
  }
  throw new Error("Expected an error to be thrown.");
}

function payload(
  overrides: Partial<DownloadTokenPayload> = {},
): DownloadTokenPayload {
  return {
    documentVersionId: "ver_1",
    userId: "user_1",
    tenantId: "tenant_1",
    expiresAt: new Date(Date.now() + 300_000).toISOString(),
    ...overrides,
  };
}

afterEach(() => {
  restoreSecret();
});

describe("download tokens", () => {
  it("signs and verifies a payload round-trip", () => {
    process.env.BETTER_AUTH_SECRET = "test-secret-value-1234567890";
    const tokenPayload = payload();
    const token = signDownloadToken(tokenPayload);
    expect(token.split(".")).toHaveLength(2);
    expect(verifyDownloadToken(token)).toEqual(tokenPayload);
  });

  it("rejects tampered payloads and signatures with UNAUTHORIZED", async () => {
    process.env.BETTER_AUTH_SECRET = "test-secret-value-1234567890";
    const token = signDownloadToken(payload());
    const [encoded, signature] = token.split(".");
    const flippedSignature =
      signature.slice(0, -1) + (signature.endsWith("A") ? "B" : "A");
    const tamperedSignature = `${encoded}.${flippedSignature}`;
    const tamperedPayload = `${Buffer.from(
      JSON.stringify(payload({ tenantId: "other_tenant" })),
    ).toString("base64url")}.${signature}`;
    for (const candidate of [
      tamperedSignature,
      tamperedPayload,
      "not-a-token",
      `${encoded}.`,
    ]) {
      const error = await captureError(() => verifyDownloadToken(candidate));
      expect(error).toBeInstanceOf(DomainError);
      expect((error as DomainError).code).toBe("UNAUTHORIZED");
      expect((error as DomainError).httpStatus).toBe(401);
    }
    const malformed = await captureError(() => verifyDownloadToken("a.b.c"));
    expect((malformed as DomainError).code).toBe("UNAUTHORIZED");
  });

  it("returns URL_EXPIRED (403) for an expired token", async () => {
    process.env.BETTER_AUTH_SECRET = "test-secret-value-1234567890";
    const expired = payload({
      expiresAt: new Date(Date.now() - 1_000).toISOString(),
    });
    const token = signDownloadToken(expired);
    const error = await captureError(() =>
      verifyDownloadToken(token, new Date(Date.now() + 1_000)),
    );
    expect(error).toBeInstanceOf(DomainError);
    expect((error as DomainError).code).toBe("URL_EXPIRED");
    expect((error as DomainError).httpStatus).toBe(403);
    const now = new Date();
    const future = signDownloadToken(
      payload({ expiresAt: new Date(now.getTime() + 60_000).toISOString() }),
    );
    expect(verifyDownloadToken(future, now).documentVersionId).toBe("ver_1");
  });

  it("fails closed when the signing secret is missing", async () => {
    delete process.env.BETTER_AUTH_SECRET;
    const signError = await captureError(() => signDownloadToken(payload()));
    expect(signError).toBeInstanceOf(DomainError);
    expect((signError as DomainError).code).toBe("INTERNAL_ERROR");
    const verifyError = await captureError(() =>
      verifyDownloadToken("payload.signature"),
    );
    expect(verifyError).toBeInstanceOf(DomainError);
    expect((verifyError as DomainError).code).toBe("UNAUTHORIZED");
    expect((verifyError as DomainError).httpStatus).toBe(401);
  });
});
