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
import { localMinutesOfInstant } from "@/lib/attendance/time";
import { LeaveCancelButton } from "@/components/attendance/leave-cancel-button";
import { NonWorkingDayCard } from "@/components/attendance/non-working-day-card";
import { AttendanceMobileHero } from "@/components/attendance/attendance-mobile-hero";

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
  vi.useRealTimers();
  window.innerWidth = 1024;
  delete (navigator as unknown as { mediaDevices?: unknown }).mediaDevices;
});

function currentJakartaTime() {
  const now = new Date();
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const values = Object.fromEntries(
    parts.map((part) => [part.type, part.value]),
  );
  return {
    today: `${values.year}-${values.month}-${values.day}`,
    minutes: localMinutesOfInstant(now, "Asia/Jakarta"),
  };
}

describe("mobile me components", () => {
  it("opens the punch sheet with work mode and photo capture", () => {
    window.innerWidth = 390;
    render(
      createElement(PunchCard, {
        today: "2026-12-28",
        timezone: "Asia/Jakarta",
        day: null,
        openCheckIn: false,
        fallbackClockInAt: null,
        fallbackClockOutAt: null,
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
    expect(screen.getByText("locationAutoHint")).toBeInTheDocument();
    expect(screen.queryByLabelText("latitude")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("longitude")).not.toBeInTheDocument();
    expect(screen.queryByText("advancedLocation")).not.toBeInTheDocument();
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
        photoRequired: true,
        wfhEnabled: true,
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "checkInButton" }));
    expect(screen.getByLabelText("photo")).toBeInTheDocument();
    expect(screen.queryByLabelText("latitude")).not.toBeInTheDocument();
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

  it("asks for confirmation before clocking in outside the shift window", () => {
    window.innerWidth = 1024;
    const { today, minutes } = currentJakartaTime();
    const startMinute = (minutes + 60) % 1440;
    const endMinute = (startMinute + 60) % 1440;
    render(
      createElement(PunchCard, {
        today,
        workDate: today,
        timezone: "Asia/Jakarta",
        shift: {
          startMinute,
          endMinute,
          crossesMidnight: false,
        },
        day: null,
        openCheckIn: false,
        fallbackClockInAt: null,
        fallbackClockOutAt: null,
        photoRequired: true,
        wfhEnabled: true,
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "checkInButton" }));
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    expect(screen.getByText("confirmClockInTitle")).toBeInTheDocument();
    expect(screen.getByText("confirmClockInDescription")).toBeInTheDocument();
    expect(screen.queryByLabelText("photo")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "cancel" }));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("skips the confirmation inside the shift window", () => {
    window.innerWidth = 1024;
    const { today } = currentJakartaTime();
    render(
      createElement(PunchCard, {
        today,
        workDate: today,
        timezone: "Asia/Jakarta",
        shift: {
          startMinute: 0,
          endMinute: 1440,
          crossesMidnight: false,
        },
        day: null,
        openCheckIn: false,
        fallbackClockInAt: null,
        fallbackClockOutAt: null,
        photoRequired: true,
        wfhEnabled: true,
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "checkInButton" }));
    expect(screen.queryByText("confirmClockInTitle")).not.toBeInTheDocument();
    expect(screen.getByLabelText("photo")).toBeInTheDocument();
  });

  it("asks for confirmation before clocking out before the shift ends", () => {
    window.innerWidth = 1024;
    const { today } = currentJakartaTime();
    render(
      createElement(PunchCard, {
        today,
        workDate: today,
        timezone: "Asia/Jakarta",
        shift: {
          startMinute: 0,
          endMinute: 1440,
          crossesMidnight: false,
        },
        day: null,
        openCheckIn: true,
        fallbackClockInAt: null,
        fallbackClockOutAt: null,
        photoRequired: true,
        wfhEnabled: true,
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "checkOutButton" }));
    expect(screen.getByText("confirmClockOutTitle")).toBeInTheDocument();
    expect(screen.getByText("confirmClockOutDescription")).toBeInTheDocument();
  });

  it("renders a non-working day state without a punch action", () => {
    const { rerender } = render(
      createElement(NonWorkingDayCard, {
        today: "2026-12-28",
        workDay: {
          isWorkingDay: false,
          nonWorkingKind: "PUBLIC_HOLIDAY",
          leaveTypeName: null,
        },
      }),
    );
    expect(screen.getByText("publicHoliday")).toBeInTheDocument();
    expect(screen.getByText("publicHolidayDetail")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();

    rerender(
      createElement(NonWorkingDayCard, {
        today: "2026-12-28",
        workDay: {
          isWorkingDay: false,
          nonWorkingKind: "WEEKLY_OFF",
          leaveTypeName: null,
        },
      }),
    );
    expect(screen.getByText("weeklyOff")).toBeInTheDocument();

    rerender(
      createElement(NonWorkingDayCard, {
        today: "2026-12-28",
        workDay: {
          isWorkingDay: false,
          nonWorkingKind: "LEAVE",
          leaveTypeName: "Annual Leave",
        },
      }),
    );
    expect(screen.getByText("leave")).toBeInTheDocument();
    expect(screen.getByText("leaveDetailWithType")).toBeInTheDocument();
  });

  it("renders the mobile attendance hero clock, date and daily quote", () => {
    window.innerWidth = 390;
    render(
      createElement(AttendanceMobileHero, {
        today: "2026-12-28",
        timezone: "Asia/Jakarta",
        initialNow: "2026-12-28T02:30:00.000Z",
        quote: {
          text: "The only people who never fail are those who never try.",
          author: "Ilka Chase",
        },
      }),
    );
    expect(
      screen.getByText(/The only people who never fail/),
    ).toBeInTheDocument();
    expect(screen.getByText("Ilka Chase")).toBeInTheDocument();
    expect(screen.getByText(/2026/)).toBeInTheDocument();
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
