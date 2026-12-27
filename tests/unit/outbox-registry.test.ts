import { afterEach, describe, expect, it } from "vitest";
import {
  EVENT_PRODUCERS,
  EVENT_TYPES,
  isEventType,
} from "@/lib/platform/events/catalogue";
import {
  getConsumersForEvent,
  registerBuiltInConsumers,
  registerConsumer,
  resetConsumers,
} from "@/lib/platform/events/registry";

describe("event catalogue", () => {
  it("contains the 16 documented event types", () => {
    expect(EVENT_TYPES).toEqual([
      "employee.created",
      "employment.started",
      "employment.assignment.changed",
      "employment.status.changed",
      "employee.terminated",
      "contract.expiry.upcoming",
      "candidate.hired",
      "leave.approved",
      "leave.cancelled",
      "attendance.exception.approved",
      "payroll.finalized",
      "payroll.adjustment.applied",
      "payroll.payment.recorded",
      "performance.cycle.published",
      "competency.gap.generated",
      "identity.access.changed",
    ]);
    for (const type of EVENT_TYPES) {
      expect(EVENT_PRODUCERS[type]).toBeTruthy();
      expect(isEventType(type)).toBe(true);
    }
    expect(EVENT_PRODUCERS["leave.approved"]).toBe("attendance/leave");
    expect(EVENT_PRODUCERS["leave.cancelled"]).toBe("attendance/leave");
    expect(isEventType("unknown.event")).toBe(false);
  });
});

describe("consumer registry", () => {
  afterEach(() => {
    resetConsumers();
  });

  it("registers, overwrites and resets consumers per event type", () => {
    const first = () => {};
    const second = () => {};
    registerConsumer("employee.created", "identity", first);
    registerConsumer("employee.created", "reporting", second);
    expect(
      getConsumersForEvent("employee.created").map((c) => c.consumerName),
    ).toEqual(["identity", "reporting"]);
    registerConsumer("employee.created", "identity", second);
    const consumers = getConsumersForEvent("employee.created");
    expect(consumers).toHaveLength(2);
    expect(consumers.find((c) => c.consumerName === "identity")?.handler).toBe(
      second,
    );
    expect(getConsumersForEvent("employee.terminated")).toEqual([]);
    expect(getConsumersForEvent("not.an.event")).toEqual([]);
    resetConsumers();
    expect(getConsumersForEvent("employee.created")).toEqual([]);
  });

  it("rejects malformed registrations", () => {
    expect(() =>
      registerConsumer("not.an.event" as never, "x", () => {}),
    ).toThrow(/Unknown event type/);
    expect(() => registerConsumer("employee.created", " ", () => {})).toThrow(
      /Consumer name/,
    );
    expect(() =>
      registerConsumer("employee.created", "x", null as never),
    ).toThrow(/Consumer handler/);
  });

  it("registers the onboarding and identity consumers", () => {
    expect(() => registerBuiltInConsumers()).not.toThrow();
    expect(
      getConsumersForEvent("employee.created").map((c) => c.consumerName),
    ).toEqual(["onboarding", "identity"]);
    for (const eventType of [
      "employment.started",
      "employment.assignment.changed",
      "employment.status.changed",
      "employee.terminated",
    ] as const) {
      expect(
        getConsumersForEvent(eventType).map((c) => c.consumerName),
      ).toEqual(["identity"]);
    }
  });
});
