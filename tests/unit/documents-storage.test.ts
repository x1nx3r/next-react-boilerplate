import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { LocalStorageAdapter } from "@/lib/documents/storage";
import { DomainError } from "@/lib/platform/errors";

let tempDir: string;
let adapter: LocalStorageAdapter;

async function captureError(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error("Expected an error to be thrown.");
}

beforeAll(() => {
  tempDir = mkdtempSync(path.join(os.tmpdir(), "hris-storage-"));
  adapter = new LocalStorageAdapter(tempDir);
});

afterAll(() => {
  rmSync(tempDir, { recursive: true, force: true });
});

describe("LocalStorageAdapter", () => {
  it("puts, gets and deletes bytes under the configured root", async () => {
    const key = "tenants/t1/documents/d1/v1-file.txt";
    const data = new TextEncoder().encode("hello storage");
    await adapter.put(key, data);
    const read = await adapter.get(key);
    expect(Buffer.from(read).toString("utf8")).toBe("hello storage");
    await adapter.delete(key);
    const missing = await captureError(adapter.get(key));
    expect(missing).toBeInstanceOf(DomainError);
    expect((missing as DomainError).code).toBe("NOT_FOUND");
    await expect(adapter.delete(key)).resolves.toBeUndefined();
  });

  it("rejects keys that escape the root or are malformed", async () => {
    const badKeys = [
      "",
      "../escape.txt",
      "a/../../escape.txt",
      "/etc/passwd",
      "a//b.txt",
      "a/./b.txt",
      "a\\b.txt",
      "a\0b.txt",
      "C:/windows/system32",
    ];
    for (const key of badKeys) {
      const putError = await captureError(
        adapter.put(key, new Uint8Array([1, 2, 3])),
      );
      expect(putError, key).toBeInstanceOf(DomainError);
      expect((putError as DomainError).code, key).toBe("VALIDATION_FAILED");
      const getError = await captureError(adapter.get(key));
      expect(getError, key).toBeInstanceOf(DomainError);
    }
  });
});
