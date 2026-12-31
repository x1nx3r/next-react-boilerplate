import { describe, expect, it } from "vitest";
import {
  resolveBreadcrumbGroupHref,
  resolveBreadcrumbModel,
} from "@/components/app-shell/breadcrumb-model";

describe("breadcrumb model", () => {
  it("resolves module routes and groups instead of falling back to the dashboard", () => {
    expect(resolveBreadcrumbModel("/performance/career")).toEqual({
      groupKey: "performance",
      itemKey: "career",
      href: "/performance/career",
      exact: true,
    });
    expect(resolveBreadcrumbModel("/notifications")).toEqual({
      groupKey: null,
      itemKey: "dashboard",
      href: "/dashboard",
      exact: true,
    });
    expect(resolveBreadcrumbModel("/admin/users")).toEqual({
      groupKey: "administration",
      itemKey: "users",
      href: "/admin/users",
      exact: true,
    });
    expect(resolveBreadcrumbModel("/me")).toEqual({
      groupKey: null,
      itemKey: "me",
      href: "/me",
      exact: true,
    });
    expect(resolveBreadcrumbModel("/me/attendance/history")).toEqual({
      groupKey: "me",
      itemKey: "attendanceHistory",
      href: "/me/attendance/history",
      exact: true,
    });
    expect(resolveBreadcrumbModel("/me/profile")).toEqual({
      groupKey: "me",
      itemKey: "myProfile",
      href: "/me/profile",
      exact: true,
    });
    expect(resolveBreadcrumbModel("/modules")).toEqual({
      groupKey: null,
      itemKey: "modules",
      href: "/modules",
      exact: true,
    });
    expect(resolveBreadcrumbModel("/modules/people")).toEqual({
      groupKey: null,
      itemKey: "people",
      href: "/modules/people",
      exact: true,
    });
    expect(resolveBreadcrumbModel("/modules/attendance-leave")).toEqual({
      groupKey: null,
      itemKey: "attendanceLeave",
      href: "/modules/attendance-leave",
      exact: true,
    });
    expect(resolveBreadcrumbModel("/settings/password")).toEqual({
      groupKey: "settings",
      itemKey: "password",
      href: "/settings/password",
      exact: true,
    });
  });

  it("uses the longest navigation prefix for detail routes", () => {
    expect(resolveBreadcrumbModel("/performance/cycles/cycle-1")).toEqual({
      groupKey: "performance",
      itemKey: "cycles",
      href: "/performance",
      exact: false,
    });
    expect(resolveBreadcrumbModel("/people/employee-1")).toEqual({
      groupKey: "people",
      itemKey: "directory",
      href: "/people",
      exact: false,
    });
  });

  it("links the group crumb to the first page the actor can open", () => {
    expect(
      resolveBreadcrumbGroupHref("performance", [
        "hris.performance.cycle.read",
      ]),
    ).toBe("/performance/my");
    expect(
      resolveBreadcrumbGroupHref("performance", [
        "hris.performance.cycle.read",
        "hris.performance.cycle.manage",
      ]),
    ).toBe("/performance");
    expect(
      resolveBreadcrumbGroupHref("administration", ["hris.identity.user.read"]),
    ).toBe("/admin/users");
    expect(resolveBreadcrumbGroupHref("settings", [])).toBe(
      "/settings/password",
    );
    expect(resolveBreadcrumbGroupHref("reports", [])).toBeNull();
  });

  it("keeps dashboard and unknown paths on the dashboard crumb", () => {
    expect(resolveBreadcrumbModel("/dashboard")).toEqual({
      groupKey: null,
      itemKey: "dashboard",
      href: "/dashboard",
      exact: true,
    });
    expect(resolveBreadcrumbModel("/unknown")).toEqual({
      groupKey: null,
      itemKey: "dashboard",
      href: "/dashboard",
      exact: true,
    });
  });
});
