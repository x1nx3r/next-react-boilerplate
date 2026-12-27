import type {
  EventConsumerHandler,
  EventType,
} from "@/lib/platform/events/catalogue";
import { isEventType } from "@/lib/platform/events/catalogue";

export type RegisteredConsumer = {
  consumerName: string;
  handler: EventConsumerHandler;
};

const consumers = new Map<EventType, Map<string, EventConsumerHandler>>();

export function registerConsumer(
  eventType: EventType,
  consumerName: string,
  handler: EventConsumerHandler,
): void {
  if (!isEventType(eventType)) {
    throw new Error(`Unknown event type: ${String(eventType)}`);
  }
  if (typeof consumerName !== "string" || consumerName.trim().length === 0) {
    throw new Error("Consumer name must be a non-empty string.");
  }
  if (typeof handler !== "function") {
    throw new Error("Consumer handler must be a function.");
  }
  const forEvent =
    consumers.get(eventType) ?? new Map<string, EventConsumerHandler>();
  forEvent.set(consumerName, handler);
  consumers.set(eventType, forEvent);
}

export function getConsumersForEvent(eventType: string): RegisteredConsumer[] {
  if (!isEventType(eventType)) return [];
  const forEvent = consumers.get(eventType);
  if (!forEvent) return [];
  return [...forEvent.entries()].map(([consumerName, handler]) => ({
    consumerName,
    handler,
  }));
}

/** Clears all registered consumers. Intended for tests. */
export function resetConsumers(): void {
  consumers.clear();
}

/**
 * Registers in-process consumers for the event catalogue. Later slices add
 * their registerConsumer(...) calls here; W0.3 ships the placeholder so the
 * dispatcher has a stable hook.
 */
export function registerBuiltInConsumers(): void {
  registerConsumer("employee.created", "onboarding", async (event) => {
    const { handleEmployeeCreatedEvent } =
      await import("@/lib/onboarding/consumer");
    await handleEmployeeCreatedEvent(event);
  });
  // Identity provisioning must run after onboarding on employee.created so the
  // activation gate sees generated onboarding tasks.
  registerConsumer("employee.created", "identity", async (event) => {
    const { handleIdentityProvisioningEvent } =
      await import("@/lib/identity/provisioning");
    await handleIdentityProvisioningEvent(event);
  });
  registerConsumer("employment.started", "identity", async (event) => {
    const { handleIdentityProvisioningEvent } =
      await import("@/lib/identity/provisioning");
    await handleIdentityProvisioningEvent(event);
  });
  registerConsumer(
    "employment.assignment.changed",
    "identity",
    async (event) => {
      const { handleIdentityAssignmentEvent } =
        await import("@/lib/identity/provisioning");
      await handleIdentityAssignmentEvent(event);
    },
  );
  registerConsumer("employment.status.changed", "identity", async (event) => {
    const { handleIdentityEmploymentStatusEvent } =
      await import("@/lib/identity/provisioning");
    await handleIdentityEmploymentStatusEvent(event);
  });
  registerConsumer("employee.terminated", "identity", async (event) => {
    const { handleIdentityEmployeeTerminatedEvent } =
      await import("@/lib/identity/provisioning");
    await handleIdentityEmployeeTerminatedEvent(event);
  });
}
