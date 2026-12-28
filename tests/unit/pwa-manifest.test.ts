import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import manifest from "@/app/manifest";
import { APP_DESCRIPTION, APP_NAME, APP_SHORT_NAME } from "@/config/app";

function pngSize(filePath: string): { width: number; height: number } {
  const bytes = readFileSync(filePath);
  expect(bytes.subarray(1, 4).toString("ascii"), filePath).toBe("PNG");
  return {
    width: bytes.readUInt32BE(16),
    height: bytes.readUInt32BE(20),
  };
}

describe("PWA manifest configuration", () => {
  it("declares an installable standalone app with STC branding", () => {
    const result = manifest();
    expect(result.name).toBe(APP_NAME);
    expect(result.short_name).toBe(APP_SHORT_NAME);
    expect(result.description).toBe(APP_DESCRIPTION);
    expect(result.start_url).toBe("/me/attendance");
    expect(result.scope).toBe("/");
    expect(result.display).toBe("standalone");
    expect(result.background_color).toBe("#ffffff");
    expect(result.theme_color).toBeTruthy();
  });

  it("ships 192, 512 and maskable icons with matching dimensions", () => {
    const result = manifest();
    const icons = result.icons ?? [];
    const bySrc = new Map(icons.map((icon) => [icon.src, icon]));
    expect(bySrc.get("/icons/icon-192.png")).toMatchObject({
      sizes: "192x192",
      type: "image/png",
      purpose: "any",
    });
    expect(bySrc.get("/icons/icon-512.png")).toMatchObject({
      sizes: "512x512",
      type: "image/png",
      purpose: "any",
    });
    expect(bySrc.get("/icons/icon-maskable-512.png")).toMatchObject({
      sizes: "512x512",
      type: "image/png",
      purpose: "maskable",
    });
    const iconFiles = [
      ["public/icons/icon-192.png", 192],
      ["public/icons/icon-512.png", 512],
      ["public/icons/icon-maskable-512.png", 512],
      ["src/app/apple-icon.png", 180],
    ] as const;
    for (const [relativePath, size] of iconFiles) {
      const fullPath = path.join(process.cwd(), relativePath);
      expect(existsSync(fullPath), relativePath).toBe(true);
      expect(pngSize(fullPath), relativePath).toEqual({
        width: size,
        height: size,
      });
    }
  });
});
