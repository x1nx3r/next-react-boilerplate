// @vitest-environment jsdom
import { createElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, within } from "@testing-library/react";

const pathnameState = vi.hoisted(() => ({ value: "/dashboard" }));

vi.mock("next/navigation", () => ({
  usePathname: () => pathnameState.value,
}));

vi.mock("next-intl", () => ({
  useTranslations:
    (namespace?: string) => (key: string, values?: Record<string, string>) => {
      const messages: Record<string, Record<string, string>> = {
        "nav.mobile": {
          label: "Main navigation",
          attendance: "Attendance",
          leave: "Leave",
          work: "Work",
          me: "Me",
        },
        "notifications.bell": {
          label: "Notifications",
          unreadLabel: "Notifications, {count} unread",
        },
      };
      const template = messages[namespace ?? ""]?.[key] ?? key;
      return template.replace("{count}", values?.count ?? "");
    },
}));

vi.mock("next/link", async () => {
  const React = await import("react");
  return {
    default: ({
      href,
      children,
      ...props
    }: {
      href?: string;
      children?: React.ReactNode;
      [key: string]: unknown;
    }) => React.createElement("a", { href: href ?? "", ...props }, children),
  };
});

import { MobileBottomNav } from "@/components/app-shell/mobile-bottom-nav";

type NavProps = {
  canAttendance: boolean;
  canLeave: boolean;
  workHref: "/approvals" | "/notifications";
  unreadCount: number;
};

const baseProps: NavProps = {
  canAttendance: false,
  canLeave: false,
  workHref: "/notifications",
  unreadCount: 0,
};

function renderNav(overrides: Partial<NavProps> = {}) {
  return render(createElement(MobileBottomNav, { ...baseProps, ...overrides }));
}

afterEach(cleanup);

describe("MobileBottomNav", () => {
  it("renders only Work and Me when the actor lacks attendance and leave permissions", () => {
    pathnameState.value = "/dashboard";
    const { container } = renderNav();
    const navElement = container.querySelector("nav") as HTMLElement;
    const nav = within(navElement);
    const links = nav.getAllByRole("link");

    expect(navElement).toHaveAttribute("aria-label", "Main navigation");
    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "/notifications",
      "/me",
    ]);
    expect(container.querySelector('[aria-current="page"]')).toBeNull();
    expect(nav.queryByText(/unread/)).toBeNull();
  });

  it("renders all four permission-aware tabs in order with active state and badge", () => {
    pathnameState.value = "/me/attendance/corrections/123";
    const { container } = renderNav({
      canAttendance: true,
      canLeave: true,
      workHref: "/approvals",
      unreadCount: 5,
    });
    const nav = within(container.querySelector("nav") as HTMLElement);
    const links = nav.getAllByRole("link");

    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "/me/attendance",
      "/me/leave",
      "/approvals",
      "/me",
    ]);
    expect(links[0]).toHaveAttribute("aria-current", "page");
    expect(links[1]).not.toHaveAttribute("aria-current");
    expect(links[3]).not.toHaveAttribute("aria-current");
    expect(within(links[2]).getByText("5")).toBeTruthy();
    expect(within(links[2]).getByText("Notifications, 5 unread")).toBeTruthy();
  });

  it("caps the Work badge at 99+", () => {
    pathnameState.value = "/notifications";
    const { container } = renderNav({ unreadCount: 120 });
    const nav = within(container.querySelector("nav") as HTMLElement);
    const workLink = nav.getByRole("link", { name: /Work/ });

    expect(within(workLink).getByText("99+")).toBeTruthy();
    expect(workLink).toHaveAttribute("aria-current", "page");
  });

  it("marks the matching section for nested me, leave, approvals and settings routes", () => {
    const activeHref = (pathname: string) => {
      pathnameState.value = pathname;
      const { container, unmount } = renderNav({
        canAttendance: true,
        canLeave: true,
        workHref: "/approvals",
      });
      try {
        const current = container.querySelectorAll('[aria-current="page"]');
        expect(current).toHaveLength(1);
        return current[0].getAttribute("href");
      } finally {
        unmount();
      }
    };

    expect(activeHref("/me/leave/new")).toBe("/me/leave");
    expect(activeHref("/approvals/approval-1")).toBe("/approvals");
    expect(activeHref("/notifications")).toBe("/approvals");
    expect(activeHref("/me/payslips")).toBe("/me");
    expect(activeHref("/settings/password")).toBe("/me");
  });
});
