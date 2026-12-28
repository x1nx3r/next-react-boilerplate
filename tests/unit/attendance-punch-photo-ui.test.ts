// @vitest-environment jsdom
import { createElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";

vi.mock("next-intl", () => ({
  useTranslations: (namespace?: string) => (key: string) =>
    namespace ? `${namespace}.${key}` : key,
}));
vi.mock("next/image", async () => {
  const React = await import("react");
  return {
    default: (props: {
      src: string;
      alt: string;
      onError?: () => void;
      className?: string;
    }) =>
      React.createElement("img", {
        src: props.src,
        alt: props.alt,
        className: props.className,
        onError: props.onError,
      }),
  };
});

import { AttendancePunchPhoto } from "@/components/attendance/attendance-punch-photo";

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
});

describe("attendance history punch photo", () => {
  it("renders a photo thumbnail that opens an enlarged dialog", () => {
    render(
      createElement(AttendancePunchPhoto, {
        label: "Check-in",
        time: "08:00",
        photoUrl: "/api/v1/attendance/events/evt-in/photo",
      }),
    );

    const trigger = screen.getByRole("button", {
      name: /me\.attendance\.calendar\.viewPhoto/,
    });
    expect(screen.getByAltText("Check-in · 08:00").getAttribute("src")).toBe(
      "/api/v1/attendance/events/evt-in/photo",
    );
    fireEvent.click(trigger);
    const dialog = screen.getByRole("dialog");
    expect(dialog).toBeInTheDocument();
    expect(within(dialog).getByText("Check-in")).toBeInTheDocument();
    expect(within(dialog).getByText("08:00")).toBeInTheDocument();
    expect(within(dialog).getByAltText("Check-in · 08:00")).toHaveAttribute(
      "src",
      "/api/v1/attendance/events/evt-in/photo",
    );
  });

  it("shows a placeholder when no photo exists or loading fails", () => {
    const { rerender } = render(
      createElement(AttendancePunchPhoto, {
        label: "Check-out",
        time: "—",
        photoUrl: null,
      }),
    );
    expect(
      screen.getByText("me.attendance.calendar.noPhoto"),
    ).toBeInTheDocument();

    rerender(
      createElement(AttendancePunchPhoto, {
        label: "Check-out",
        time: "17:00",
        photoUrl: "/api/v1/attendance/events/evt-out/photo",
      }),
    );
    fireEvent.error(screen.getByAltText("Check-out · 17:00"));
    expect(
      screen.getByText("me.attendance.calendar.noPhoto"),
    ).toBeInTheDocument();
  });
});
