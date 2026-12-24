import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  isAttendanceDayStatus,
  isCorrectionStatus,
} from "@/components/attendance/helpers";

describe("attendance UI status validation and route boundaries", () => {
  it("rejects unknown correction and day status filters before querying", () => {
    expect(isCorrectionStatus("PENDING")).toBe(true);
    expect(isCorrectionStatus("BOGUS")).toBe(false);
    expect(isAttendanceDayStatus("EXCEPTION")).toBe(true);
    expect(isAttendanceDayStatus("BOGUS")).toBe(false);
  });

  it("ships loading and error boundaries for correction decision and bulk routes", () => {
    const routes = [
      "src/app/(app)/corrections/bulk",
      "src/app/(app)/corrections/[correctionId]/decision",
    ];
    for (const route of routes) {
      expect(existsSync(path.join(process.cwd(), route, "loading.tsx"))).toBe(
        true,
      );
      expect(existsSync(path.join(process.cwd(), route, "error.tsx"))).toBe(
        true,
      );
    }
  });
});
