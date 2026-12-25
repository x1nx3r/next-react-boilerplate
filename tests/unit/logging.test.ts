import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  describeUnexpectedError,
  logUnexpectedError,
} from "@/lib/platform/logging";

describe("redacted unexpected error logging", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("logs only safe error details without raw message, meta or PII", () => {
    const logSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const error = Object.assign(
      new Error("failed for siti@example.com nik 3173010101900001"),
      {
        code: "INTERNAL_ERROR",
        meta: {
          legalName: "Siti Rahma",
          personalEmail: "siti.personal@example.com",
          bankAccountNumber: "1234567890123456",
          token: "secret-token",
        },
        cause: new Error("db password hunter2"),
      },
    );
    logUnexpectedError("test.scope", error, {
      requestId: "req_safe_1",
      personalEmail: "siti.personal@example.com",
    });
    expect(logSpy).toHaveBeenCalledTimes(1);
    const args = logSpy.mock.calls[0];
    expect(args).not.toContain(error);
    const serialized = JSON.stringify(args);
    expect(serialized).toContain("test.scope");
    expect(serialized).toContain("req_safe_1");
    expect(serialized).toContain("INTERNAL_ERROR");
    expect(serialized).not.toContain("siti@example.com");
    expect(serialized).not.toContain("siti.personal@example.com");
    expect(serialized).not.toContain("siti@gmail");
    expect(serialized).not.toContain("Siti Rahma");
    expect(serialized).not.toContain("3173010101900001");
    expect(serialized).not.toContain("1234567890123456");
    expect(serialized).not.toContain("hunter2");
    expect(serialized).not.toContain("secret-token");
    expect(serialized).not.toContain("meta");
    expect(serialized).not.toContain("stack");
  });

  it("does not echo unsupported code values or non-error text", () => {
    const details = describeUnexpectedError(
      { code: "not a safe code: siti@example.com", message: "Siti Rahma" },
      { nik: "3173010101900001", module: "test" },
    );
    expect(details.module).toBe("test");
    expect(details.name).toBe("UnknownError");
    expect("code" in details).toBe(false);
    const serialized = JSON.stringify(details);
    expect(serialized).not.toContain("siti@example.com");
    expect(serialized).not.toContain("Siti Rahma");
    expect(serialized).not.toContain("3173010101900001");
  });
});

function collectSourceFiles(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    if (entry === "generated" || entry === "node_modules") continue;
    const full = join(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) collectSourceFiles(full, out);
    else if (/\.(ts|tsx)$/.test(entry)) out.push(full);
  }
  return out;
}

describe("server error logging guard", () => {
  it("routes all server console.error calls through the redacted logger", () => {
    const offenders = collectSourceFiles("src")
      .filter((file) => !file.endsWith("src/lib/platform/logging.ts"))
      .filter((file) => /console\.error\s*\(/.test(readFileSync(file, "utf8")));
    expect(offenders).toEqual([]);
  });
});
