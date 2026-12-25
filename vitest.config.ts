import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    tsconfigPaths: true,
  },
  test: {
    environment: "node",
    include: ["tests/unit/**/*.test.ts"],
    testTimeout: 30000,
    hookTimeout: 30000,
    setupFiles: ["tests/unit/setup.ts"],
    globals: true,
    hookTimeout: 60_000,
    testTimeout: 30_000,
    maxWorkers: 6,
  },
});
