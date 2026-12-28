import { describe, expect, it } from "vitest";
import { resolveMobileNavActive } from "@/components/app-shell/mobile-nav";

describe("mobile bottom navigation matching", () => {
  it("keeps attendance and leave nested routes on their own tabs", () => {
    expect(resolveMobileNavActive("/me/attendance")).toBe("attendance");
    expect(resolveMobileNavActive("/me/attendance/corrections")).toBe(
      "attendance",
    );
    expect(resolveMobileNavActive("/me/attendance/corrections/abc")).toBe(
      "attendance",
    );
    expect(resolveMobileNavActive("/me/leave")).toBe("leave");
    expect(resolveMobileNavActive("/me/leave/new")).toBe("leave");
  });

  it("maps work routes to the work tab", () => {
    expect(resolveMobileNavActive("/approvals")).toBe("work");
    expect(resolveMobileNavActive("/approvals/approval-1")).toBe("work");
    expect(resolveMobileNavActive("/notifications")).toBe("work");
    expect(resolveMobileNavActive("/notifications?unreadOnly=1")).toBe("work");
  });

  it("maps remaining me and settings routes to the me tab", () => {
    expect(resolveMobileNavActive("/me")).toBe("me");
    expect(resolveMobileNavActive("/me/payslips")).toBe("me");
    expect(resolveMobileNavActive("/me/profile")).toBe("me");
    expect(resolveMobileNavActive("/settings/password")).toBe("me");
    expect(resolveMobileNavActive("/settings/appearance")).toBe("me");
  });

  it("does not claim unrelated routes", () => {
    expect(resolveMobileNavActive("/dashboard")).toBeNull();
    expect(resolveMobileNavActive("/people")).toBeNull();
    expect(resolveMobileNavActive("/attendance")).toBeNull();
  });
});
