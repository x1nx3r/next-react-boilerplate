import { describe, expect, it } from "vitest";
import { parseUploadRequest } from "@/lib/documents/upload-request";

describe("parseUploadRequest", () => {
  it("prefers an explicit multipart mimeType over octet-stream blob type", async () => {
    const form = new FormData();
    form.append(
      "file",
      new File([new Uint8Array([1, 2, 3, 4])], "doc.pdf", {
        type: "application/octet-stream",
      }),
    );
    form.append("mimeType", "application/pdf");
    form.append("documentTypeCode", "CONTRACT");
    form.append("entityType", "EMPLOYEE");
    form.append("entityId", "emp-1");
    const request = new Request("http://localhost/api/v1/documents", {
      method: "POST",
      body: form,
    });
    const parsed = await parseUploadRequest(request);
    expect(parsed.fileName).toBe("doc.pdf");
    expect(parsed.mimeType).toBe("application/pdf");
    expect(parsed.bytes.byteLength).toBe(4);
    expect(parsed.documentTypeCode).toBe("CONTRACT");
    expect(parsed.entityType).toBe("EMPLOYEE");
    expect(parsed.entityId).toBe("emp-1");
  });

  it("falls back to the blob type when no explicit mimeType is supplied", async () => {
    const form = new FormData();
    form.append(
      "file",
      new File([new Uint8Array([5, 6])], "photo.png", { type: "image/png" }),
    );
    const request = new Request("http://localhost/api/v1/documents", {
      method: "POST",
      body: form,
    });
    const parsed = await parseUploadRequest(request);
    expect(parsed.mimeType).toBe("image/png");
    expect(parsed.bytes.byteLength).toBe(2);
  });

  it("supports JSON base64 uploads", async () => {
    const request = new Request("http://localhost/api/v1/documents", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        fileName: "doc.pdf",
        mimeType: "application/pdf",
        bytesBase64: Buffer.from([1, 2, 3, 4]).toString("base64"),
      }),
    });
    const parsed = await parseUploadRequest(request);
    expect(parsed.fileName).toBe("doc.pdf");
    expect(parsed.mimeType).toBe("application/pdf");
    expect(Buffer.from(parsed.bytes)).toEqual(Buffer.from([1, 2, 3, 4]));
  });
});
