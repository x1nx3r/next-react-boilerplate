import { describe, expect, it } from "vitest";
import { parseActiveParam, readOptionalJsonBody } from "@/lib/attendance/http";
import { requireIdempotencyKey } from "@/lib/attendance/schemas";
import { DomainError } from "@/lib/platform/errors";

describe("attendance HTTP helpers", () => {
  it("accepts an empty DELETE body", async () => {
    const request = new Request("http://localhost/delete", {
      method: "DELETE",
    });
    const body = await readOptionalJsonBody(request);
    expect(body).toEqual({});
  });
  it("reads a client_request_id body key when no header is present", async () => {
    const request = new Request("http://localhost/delete", {
      method: "DELETE",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ client_request_id: "body-delete-1" }),
    });
    const body = await readOptionalJsonBody(request);
    expect(requireIdempotencyKey(request, body)).toBe("body-delete-1");
  });
  it("prefers the Idempotency-Key header over the body key", async () => {
    const request = new Request("http://localhost/delete", {
      method: "DELETE",
      headers: { "idempotency-key": "header-key" },
      body: JSON.stringify({ client_request_id: "body-key" }),
    });
    const body = await readOptionalJsonBody(request);
    expect(requireIdempotencyKey(request, body)).toBe("header-key");
  });
  it("rejects invalid JSON and a missing key", async () => {
    const bad = new Request("http://localhost/delete", {
      method: "DELETE",
      body: "{",
    });
    await expect(readOptionalJsonBody(bad)).rejects.toMatchObject({
      code: "VALIDATION_FAILED",
    });
    const missing = new Request("http://localhost/delete", {
      method: "DELETE",
      body: "{}",
    });
    const body = await readOptionalJsonBody(missing);
    let error: unknown;
    try {
      requireIdempotencyKey(missing, body);
    } catch (caught) {
      error = caught;
    }
    expect(error).toBeInstanceOf(DomainError);
    expect((error as DomainError).fields?.idempotencyKey).toBe(
      "must_not_be_empty",
    );
  });
  it("parses the active query filter", () => {
    expect(parseActiveParam(new URL("http://localhost?active=true"))).toBe(
      true,
    );
    expect(parseActiveParam(new URL("http://localhost?active=false"))).toBe(
      false,
    );
    expect(parseActiveParam(new URL("http://localhost"))).toBeUndefined();
    let error: unknown;
    try {
      parseActiveParam(new URL("http://localhost?active=maybe"));
    } catch (caught) {
      error = caught;
    }
    expect(error).toBeInstanceOf(DomainError);
    expect((error as DomainError).code).toBe("VALIDATION_FAILED");
  });
});
