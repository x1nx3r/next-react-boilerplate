import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { domainError } from "@/lib/platform/errors";

export interface StorageAdapter {
  put(key: string, bytes: Uint8Array): Promise<void>;
  get(key: string): Promise<Buffer>;
  delete(key: string): Promise<void>;
}

function normalizeStorageKey(key: string): string {
  if (typeof key !== "string" || key.length === 0) {
    throw domainError("VALIDATION_FAILED", { key: "invalid_storage_key" });
  }
  if (key.includes("\0") || key.includes("\\")) {
    throw domainError("VALIDATION_FAILED", { key: "invalid_storage_key" });
  }
  if (path.posix.isAbsolute(key) || /^[a-zA-Z]:/.test(key)) {
    throw domainError("VALIDATION_FAILED", { key: "invalid_storage_key" });
  }
  const segments = key.split("/");
  for (const segment of segments) {
    if (segment.length === 0 || segment === "." || segment === "..") {
      throw domainError("VALIDATION_FAILED", { key: "invalid_storage_key" });
    }
  }
  return segments.join("/");
}

export class LocalStorageAdapter implements StorageAdapter {
  private readonly root: string;

  constructor(rootDir: string) {
    if (typeof rootDir !== "string" || rootDir.trim().length === 0) {
      throw new Error("Storage root directory is required.");
    }
    this.root = path.resolve(rootDir);
  }

  private resolveKey(key: string): string {
    const normalized = normalizeStorageKey(key);
    const target = path.resolve(this.root, ...normalized.split("/"));
    const rootPrefix = this.root.endsWith(path.sep)
      ? this.root
      : `${this.root}${path.sep}`;
    if (target !== this.root && !target.startsWith(rootPrefix)) {
      throw domainError("VALIDATION_FAILED", { key: "invalid_storage_key" });
    }
    return target;
  }

  async put(key: string, bytes: Uint8Array): Promise<void> {
    const target = this.resolveKey(key);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, bytes);
  }

  async get(key: string): Promise<Buffer> {
    const target = this.resolveKey(key);
    try {
      return await readFile(target);
    } catch (error) {
      if (
        error &&
        typeof error === "object" &&
        (error as { code?: string }).code === "ENOENT"
      ) {
        throw domainError("NOT_FOUND", { key: "not_found" });
      }
      throw error;
    }
  }

  async delete(key: string): Promise<void> {
    const target = this.resolveKey(key);
    await rm(target, { force: true });
  }
}

let storageSingleton: StorageAdapter | null = null;

export function getStorage(): StorageAdapter {
  if (!storageSingleton) {
    const root = process.env.UPLOAD_DIR ?? "./var/uploads";
    storageSingleton = new LocalStorageAdapter(root);
  }
  return storageSingleton;
}
