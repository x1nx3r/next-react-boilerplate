import { describe, expect, it } from "vitest";
import {
  buildNotificationsHref,
  firstSearchParam,
  formatUnreadBadge,
  groupNotificationsByDay,
  parseCursorHistory,
  parseUnreadOnlyParam,
  popCursorHistory,
  pushCursorHistory,
} from "@/components/notifications/helpers";

describe("formatUnreadBadge", () => {
  it("returns null for zero, negative and non-finite counts", () => {
    expect(formatUnreadBadge(0)).toBeNull();
    expect(formatUnreadBadge(-5)).toBeNull();
    expect(formatUnreadBadge(Number.NaN)).toBeNull();
    expect(formatUnreadBadge(Number.POSITIVE_INFINITY)).toBeNull();
    expect(formatUnreadBadge(0.9)).toBeNull();
  });

  it("renders exact counts up to 99", () => {
    expect(formatUnreadBadge(1)).toBe("1");
    expect(formatUnreadBadge(42)).toBe("42");
    expect(formatUnreadBadge(99)).toBe("99");
  });

  it("caps counts above 99 at 99+", () => {
    expect(formatUnreadBadge(100)).toBe("99+");
    expect(formatUnreadBadge(12345)).toBe("99+");
  });
});

describe("groupNotificationsByDay", () => {
  it("groups consecutive notifications by their formatted day", () => {
    const formatDay = (date: Date) => date.toISOString().slice(0, 10);
    const items = [
      { id: "a", createdAt: new Date("2026-12-28T09:00:00Z") },
      { id: "b", createdAt: new Date("2026-12-28T08:00:00Z") },
      { id: "c", createdAt: new Date("2026-12-27T10:00:00Z") },
    ];
    const groups = groupNotificationsByDay(items, formatDay);
    expect(groups.map((group) => group.label)).toEqual([
      "2026-12-28",
      "2026-12-27",
    ]);
    expect(groups[0]?.items.map((item) => item.id)).toEqual(["a", "b"]);
    expect(groups[1]?.items.map((item) => item.id)).toEqual(["c"]);
  });
});

describe("parseUnreadOnlyParam", () => {
  it("enables the filter for truthy search values", () => {
    expect(parseUnreadOnlyParam("1")).toBe(true);
    expect(parseUnreadOnlyParam("true")).toBe(true);
    expect(parseUnreadOnlyParam(" TRUE ")).toBe(true);
    expect(parseUnreadOnlyParam(["1", "0"])).toBe(true);
  });

  it("disables the filter for missing or false values", () => {
    expect(parseUnreadOnlyParam(undefined)).toBe(false);
    expect(parseUnreadOnlyParam("")).toBe(false);
    expect(parseUnreadOnlyParam("0")).toBe(false);
    expect(parseUnreadOnlyParam("false")).toBe(false);
    expect(parseUnreadOnlyParam([])).toBe(false);
  });
});

describe("notifications pagination helpers", () => {
  it("normalizes array search params and builds filter links", () => {
    expect(firstSearchParam(["1", "0"])).toBe("1");
    expect(firstSearchParam(undefined)).toBe("");
    expect(
      buildNotificationsHref({ unreadOnly: false, cursor: null, history: [] }),
    ).toBe("/notifications");
    expect(
      buildNotificationsHref({ unreadOnly: true, cursor: null, history: [] }),
    ).toBe("/notifications?unreadOnly=1");
  });

  it("parses cursor history while preserving the root marker", () => {
    expect(parseCursorHistory(undefined)).toEqual([]);
    expect(parseCursorHistory("_")).toEqual([""]);
    expect(parseCursorHistory("2026-01-01T00:00:00.000Z|abc,_")).toEqual([
      "2026-01-01T00:00:00.000Z|abc",
      "",
    ]);
    expect(parseCursorHistory(" ")).toEqual([]);
  });

  it("pushes and pops cursor history like a stack", () => {
    const pushed = pushCursorHistory([], null);
    expect(pushed).toEqual([""]);
    const second = pushCursorHistory(pushed, "cursor-1");
    expect(second).toEqual(["", "cursor-1"]);
    const popped = popCursorHistory(second);
    expect(popped).toEqual({ history: [""], cursor: "cursor-1" });
    expect(popCursorHistory(popped.history)).toEqual({
      history: [],
      cursor: null,
    });
    expect(popCursorHistory([])).toEqual({ history: [], cursor: null });
  });

  it("builds next-page links that keep the filter and history", () => {
    const href = buildNotificationsHref({
      unreadOnly: true,
      cursor: "2026-01-01T00:00:00.000Z|row-50",
      history: ["", "cursor-prev"],
    });
    const url = new URL(href, "http://localhost");
    expect(url.pathname).toBe("/notifications");
    expect(url.searchParams.get("unreadOnly")).toBe("1");
    expect(url.searchParams.get("cursor")).toBe(
      "2026-01-01T00:00:00.000Z|row-50",
    );
    expect(url.searchParams.get("history")).toBe("_,cursor-prev");
  });

  it("preserves a custom page size in notification links", () => {
    const href = buildNotificationsHref({
      unreadOnly: true,
      cursor: "next",
      history: ["_"],
      pageSize: 10,
    });
    const url = new URL(href, "http://localhost");
    expect(url.searchParams.get("pageSize")).toBe("10");
    expect(
      new URL(
        buildNotificationsHref({
          unreadOnly: false,
          cursor: null,
          history: [],
          pageSize: 50,
        }),
        "http://localhost",
      ).searchParams.has("pageSize"),
    ).toBe(false);
  });
});
