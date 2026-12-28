import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { DomainError } from "@/lib/platform/errors";
import {
  sanitizeProfilePhotoFileName,
  validateProfilePhotoFile,
} from "@/lib/people/profile-photo-file";
import { profilePhotoUrl } from "@/lib/people/profile-photo-url";

const PNG_BYTES = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);
const JPEG_BYTES = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);

function captureError(fn: () => unknown): DomainError {
  try {
    fn();
  } catch (error) {
    if (error instanceof DomainError) return error;
    throw error;
  }
  throw new Error("Expected DomainError");
}

describe("profile photo validation", () => {
  it("accepts PNG and JPEG images and computes a checksum", () => {
    const png = validateProfilePhotoFile(
      {
        fileName: "../../me/avatar.png",
        mimeType: "image/png",
        bytes: PNG_BYTES,
      },
      1024,
    );
    expect(png).toMatchObject({
      fileName: "avatar.png",
      mimeType: "image/png",
      sizeBytes: PNG_BYTES.byteLength,
      checksumSha256: createHash("sha256").update(PNG_BYTES).digest("hex"),
    });

    const jpeg = validateProfilePhotoFile(
      {
        fileName: "avatar.JPG",
        mimeType: "image/jpg",
        bytes: JPEG_BYTES,
      },
      1024,
    );
    expect(jpeg.mimeType).toBe("image/jpeg");
    expect(jpeg.fileName).toBe("avatar.JPG");
  });

  it("rejects empty, oversized, unsupported and mismatched files", () => {
    expect(
      captureError(() =>
        validateProfilePhotoFile(
          {
            fileName: "empty.png",
            mimeType: "image/png",
            bytes: new Uint8Array(),
          },
          1024,
        ),
      ).fields?.file,
    ).toBe("file_required");
    expect(
      captureError(() =>
        validateProfilePhotoFile(
          {
            fileName: "big.png",
            mimeType: "image/png",
            bytes: new Uint8Array(PNG_BYTES.length + 1),
          },
          PNG_BYTES.length,
        ),
      ).fields?.file,
    ).toBe("file_too_large");
    expect(
      captureError(() =>
        validateProfilePhotoFile(
          { fileName: "x.gif", mimeType: "image/gif", bytes: PNG_BYTES },
          1024,
        ),
      ).fields?.file,
    ).toBe("invalid_image");
    expect(
      captureError(() =>
        validateProfilePhotoFile(
          { fileName: "x.png", mimeType: "image/png", bytes: JPEG_BYTES },
          1024,
        ),
      ).fields?.file,
    ).toBe("invalid_image");
    expect(
      captureError(() =>
        validateProfilePhotoFile(
          {
            fileName: "x.png",
            mimeType: "image/png",
            bytes: new Uint8Array([1, 2, 3, 4]),
          },
          1024,
        ),
      ).fields?.file,
    ).toBe("invalid_image");
  });

  it("sanitizes names and falls back by mime type", () => {
    expect(sanitizeProfilePhotoFileName("../../etc/passwd", "image/png")).toBe(
      "passwd",
    );
    expect(sanitizeProfilePhotoFileName("", "image/jpeg")).toBe(
      "profile-photo.jpg",
    );
    expect(sanitizeProfilePhotoFileName("", "image/png")).toBe(
      "profile-photo.png",
    );
  });
});

describe("profile photo URL", () => {
  it("returns a cache-busted authenticated route URL", () => {
    expect(profilePhotoUrl("emp-1", "doc-1")).toBe(
      "/api/v1/employees/emp-1/photo?v=doc-1",
    );
    expect(profilePhotoUrl("emp 1", "doc/1")).toBe(
      "/api/v1/employees/emp%201/photo?v=doc%2F1",
    );
    expect(profilePhotoUrl("emp-1", null)).toBeNull();
    expect(profilePhotoUrl("", "doc-1")).toBeNull();
  });
});
