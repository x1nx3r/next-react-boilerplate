// @vitest-environment jsdom
import { createElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));
vi.mock("next-intl", () => ({
  useLocale: () => "en",
  useTranslations: () => (key: string) => key,
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("next-safe-action/hooks", () => ({
  useAction: () => ({ execute: vi.fn(), isPending: false }),
}));
vi.mock("@/lib/attendance/me-actions", () => ({
  cancelLeaveAction: {},
}));

import { PunchCard } from "@/components/attendance/punch-card";
import { LeaveCancelButton } from "@/components/attendance/leave-cancel-button";

if (!("ResizeObserver" in globalThis)) {
  class ResizeObserverStub {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  (
    globalThis as unknown as { ResizeObserver: typeof ResizeObserverStub }
  ).ResizeObserver = ResizeObserverStub;
}

afterEach(() => {
  cleanup();
  window.innerWidth = 1024;
  delete (navigator as unknown as { mediaDevices?: unknown }).mediaDevices;
});

describe("mobile me components", () => {
  it("opens the punch sheet with work mode, photo capture and advanced location", () => {
    window.innerWidth = 390;
    render(
      createElement(PunchCard, {
        today: "2026-12-28",
        timezone: "Asia/Jakarta",
        day: null,
        openCheckIn: false,
        fallbackClockInAt: null,
        fallbackClockOutAt: null,
        hasTodayEvents: false,
        photoRequired: true,
        wfhEnabled: true,
      }),
    );
    const trigger = screen.getByRole("button", { name: "checkInButton" });
    expect(trigger.className).toContain("h-12");
    fireEvent.click(trigger);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText("punchSheetDescription")).toBeInTheDocument();
    const photo = screen.getByLabelText("photo") as HTMLInputElement;
    expect(photo.getAttribute("capture")).toBe("user");
    expect(screen.getByText("advancedLocation")).toBeInTheDocument();
    expect(screen.queryByLabelText("latitude")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /advancedLocation/ }));
    expect(screen.getByLabelText("latitude")).toBeInTheDocument();
  });

  it("renders an inline verification stage instead of a bottom sheet on desktop", () => {
    window.innerWidth = 1024;
    render(
      createElement(PunchCard, {
        today: "2026-12-28",
        timezone: "Asia/Jakarta",
        day: null,
        openCheckIn: false,
        fallbackClockInAt: null,
        fallbackClockOutAt: null,
        hasTodayEvents: false,
        photoRequired: true,
        wfhEnabled: true,
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "checkInButton" }));
    expect(screen.getByLabelText("photo")).toBeInTheDocument();
    expect(screen.queryByLabelText("latitude")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /advancedLocation/ }));
    expect(screen.getByLabelText("latitude")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("does not start the camera automatically while idle", () => {
    const getUserMedia = vi.fn();
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: { getUserMedia },
    });
    window.innerWidth = 1024;
    render(
      createElement(PunchCard, {
        today: "2026-12-28",
        timezone: "Asia/Jakarta",
        day: null,
        openCheckIn: false,
        fallbackClockInAt: null,
        fallbackClockOutAt: null,
        hasTodayEvents: false,
        photoRequired: true,
        wfhEnabled: true,
      }),
    );
    expect(
      screen.getByRole("button", { name: "checkInButton" }),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText("photo")).not.toBeInTheDocument();
    expect(getUserMedia).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "checkInButton" }));
    expect(screen.getByLabelText("photo")).toBeInTheDocument();
    expect(getUserMedia).toHaveBeenCalled();
  });

  it("opens a bottom sheet for cancel on mobile", () => {
    window.innerWidth = 390;
    render(
      createElement(LeaveCancelButton, {
        requestId: "req-1",
        requiresReason: true,
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "cancel" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByLabelText("cancelReason")).toBeInTheDocument();
  });
});
