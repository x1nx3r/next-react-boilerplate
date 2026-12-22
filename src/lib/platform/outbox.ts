import { ulid } from "ulid";
import type { Prisma } from "@/generated/prisma/client";
import { getPlatformPrisma } from "@/lib/platform/db";
import {
  EVENT_PRODUCERS,
  EVENT_TYPES,
  isEventType,
  type EventConsumerHandler,
  type EventPayload,
  type EventPayloadBase,
  type EventType,
  type OutboxEvent,
} from "@/lib/platform/events/catalogue";
import {
  getConsumersForEvent,
  registerBuiltInConsumers,
} from "@/lib/platform/events/registry";
import { domainError } from "@/lib/platform/errors";
import { toJsonValue } from "@/lib/platform/json";

export {
  EVENT_PRODUCERS,
  EVENT_TYPES,
  isEventType,
  type EventConsumerHandler,
  type EventPayload,
  type EventPayloadBase,
  type EventType,
  type OutboxEvent,
};

export type EnqueueEventInput = {
  tenantId: string;
  eventType: EventType;
  aggregateType: string;
  aggregateId: string;
  payload: Record<string, unknown>;
  schemaVersion?: number;
  correlationId?: string | null;
  occurredAt?: Date;
  producer?: string;
};

export type DispatchStats = {
  processed: number;
  delivered: number;
  failed: number;
};

const BATCH_SIZE = 50;
const MAX_ATTEMPTS = 5;
const BACKOFF_BASE_MS = 30_000;

function requireString(value: unknown, field: string): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw domainError("VALIDATION_FAILED", { [field]: "must_not_be_empty" });
  }
  return value;
}

export async function enqueueEvent(
  tx: Prisma.TransactionClient,
  input: EnqueueEventInput,
): Promise<string> {
  if (typeof input.eventType !== "string" || !isEventType(input.eventType)) {
    throw domainError("VALIDATION_FAILED", {
      eventType: "unknown_event_type",
    });
  }
  const tenantId = requireString(input.tenantId, "tenantId");
  const aggregateType = requireString(input.aggregateType, "aggregateType");
  const aggregateId = requireString(input.aggregateId, "aggregateId");
  if (
    typeof input.payload !== "object" ||
    input.payload === null ||
    Array.isArray(input.payload)
  ) {
    throw domainError("VALIDATION_FAILED", {
      payload: "must_be_an_object",
    });
  }
  const schemaVersion = input.schemaVersion ?? 1;
  if (!Number.isInteger(schemaVersion) || schemaVersion < 1) {
    throw domainError("VALIDATION_FAILED", {
      schemaVersion: "must_be_positive_integer",
    });
  }
  const occurredAt =
    input.occurredAt === undefined ? new Date() : input.occurredAt;
  if (!(occurredAt instanceof Date) || Number.isNaN(occurredAt.getTime())) {
    throw domainError("VALIDATION_FAILED", {
      occurredAt: "invalid_date",
    });
  }
  if (
    input.correlationId !== undefined &&
    input.correlationId !== null &&
    typeof input.correlationId !== "string"
  ) {
    throw domainError("VALIDATION_FAILED", {
      correlationId: "must_be_a_string",
    });
  }
  const correlationId = input.correlationId ?? null;
  const payloadProducer =
    typeof input.payload.producer === "string"
      ? input.payload.producer
      : undefined;
  const producer =
    input.producer ?? payloadProducer ?? EVENT_PRODUCERS[input.eventType];

  const eventId = ulid();
  const envelope: EventPayload = {
    ...input.payload,
    eventId,
    occurredAt: occurredAt.toISOString(),
    producer,
    tenantId,
    entityId: aggregateId,
    schemaVersion,
    correlationId,
  };

  await tx.domainEvent.create({
    data: {
      id: eventId,
      tenantId,
      eventType: input.eventType,
      aggregateType,
      aggregateId,
      payload: toJsonValue(envelope),
      schemaVersion,
      correlationId,
      occurredAt,
      status: "PENDING",
      attempts: 0,
      availableAt: occurredAt,
    },
  });
  return eventId;
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}

function toOutboxEvent(row: {
  id: string;
  tenantId: string;
  eventType: string;
  aggregateType: string;
  aggregateId: string;
  payload: Prisma.JsonValue;
  schemaVersion: number;
  correlationId: string | null;
  occurredAt: Date;
  status: string;
  attempts: number;
  availableAt: Date;
  processedAt: Date | null;
  lastError: string | null;
  createdAt: Date;
}): OutboxEvent {
  return {
    id: row.id,
    tenantId: row.tenantId,
    eventType: row.eventType as EventType,
    aggregateType: row.aggregateType,
    aggregateId: row.aggregateId,
    payload: row.payload as EventPayload,
    schemaVersion: row.schemaVersion,
    correlationId: row.correlationId,
    occurredAt: row.occurredAt,
    status: row.status as OutboxEvent["status"],
    attempts: row.attempts,
    availableAt: row.availableAt,
    processedAt: row.processedAt,
    lastError: row.lastError,
    createdAt: row.createdAt,
  };
}

/**
 * Drains one batch (up to 50) of due PENDING events, delivering each to every
 * registered consumer with per-consumer dedupe and bounded exponential retry.
 * Handler failures are isolated and never escape the loop.
 */
export async function dispatchEvents(
  now: Date = new Date(),
): Promise<DispatchStats> {
  registerBuiltInConsumers();
  const prisma = getPlatformPrisma();
  const stats: DispatchStats = { processed: 0, delivered: 0, failed: 0 };

  const candidates = await prisma.domainEvent.findMany({
    where: { status: "PENDING", availableAt: { lte: now } },
    orderBy: [{ occurredAt: "asc" }, { id: "asc" }],
    take: BATCH_SIZE,
  });
  if (candidates.length === 0) return stats;

  const candidateIds = candidates.map((event) => event.id);
  const claim = await prisma.domainEvent.updateMany({
    where: { id: { in: candidateIds }, status: "PENDING" },
    data: { status: "PROCESSING" },
  });
  if (claim.count === 0) return stats;

  const claimed = await prisma.domainEvent.findMany({
    where: { id: { in: candidateIds }, status: "PROCESSING" },
    orderBy: [{ occurredAt: "asc" }, { id: "asc" }],
  });

  for (const event of claimed) {
    const registered = getConsumersForEvent(event.eventType);
    const existingDeliveries = await prisma.eventDelivery.findMany({
      where: { eventId: event.id },
    });
    const deliveryByConsumer = new Map(
      existingDeliveries.map((delivery) => [delivery.consumer, delivery]),
    );

    let cycleFailed = false;
    let lastErrorMessage: string | null = null;

    for (const consumer of registered) {
      const existing = deliveryByConsumer.get(consumer.consumerName);
      if (existing?.status === "DONE") continue;

      try {
        await consumer.handler(toOutboxEvent(event));
        await prisma.eventDelivery.upsert({
          where: {
            eventId_consumer: {
              eventId: event.id,
              consumer: consumer.consumerName,
            },
          },
          create: {
            eventId: event.id,
            consumer: consumer.consumerName,
            status: "DONE",
            processedAt: now,
          },
          update: {
            status: "DONE",
            processedAt: now,
            lastError: null,
          },
        });
        stats.delivered += 1;
      } catch (error) {
        const message = errorMessage(error);
        cycleFailed = true;
        lastErrorMessage = message;
        stats.failed += 1;
        await prisma.eventDelivery.upsert({
          where: {
            eventId_consumer: {
              eventId: event.id,
              consumer: consumer.consumerName,
            },
          },
          create: {
            eventId: event.id,
            consumer: consumer.consumerName,
            status: "FAILED",
            processedAt: null,
            lastError: message,
          },
          update: {
            status: "FAILED",
            processedAt: null,
            lastError: message,
          },
        });
      }
    }

    stats.processed += 1;

    if (cycleFailed) {
      const nextAttempts = event.attempts + 1;
      const exhausted = nextAttempts >= MAX_ATTEMPTS;
      await prisma.domainEvent.update({
        where: { id: event.id },
        data: exhausted
          ? {
              status: "FAILED",
              attempts: nextAttempts,
              lastError: lastErrorMessage,
              availableAt: now,
              processedAt: now,
            }
          : {
              status: "PENDING",
              attempts: nextAttempts,
              lastError: lastErrorMessage,
              availableAt: new Date(
                now.getTime() + 2 ** nextAttempts * BACKOFF_BASE_MS,
              ),
              processedAt: null,
            },
      });
    } else {
      await prisma.domainEvent.update({
        where: { id: event.id },
        data: {
          status: "DONE",
          processedAt: now,
          lastError: null,
        },
      });
    }
  }

  return stats;
}
