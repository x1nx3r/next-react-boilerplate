export const EVENT_TYPES = [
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
] as const;

export type EventType = (typeof EVENT_TYPES)[number];

export const EVENT_PRODUCERS: Record<EventType, string> = {
  "employee.created": "people",
  "employment.started": "people",
  "employment.assignment.changed": "people",
  "employment.status.changed": "people",
  "employee.terminated": "people",
  "contract.expiry.upcoming": "people",
  "candidate.hired": "hiring",
  "leave.approved": "attendance/leave",
  "leave.cancelled": "attendance/leave",
  "attendance.exception.approved": "attendance",
  "payroll.finalized": "payroll",
  "payroll.adjustment.applied": "payroll",
  "payroll.payment.recorded": "payroll",
  "performance.cycle.published": "performance",
  "competency.gap.generated": "performance",
  "identity.access.changed": "identity",
};

export function isEventType(value: string): value is EventType {
  return (EVENT_TYPES as readonly string[]).includes(value);
}

export type EventPayloadBase = {
  eventId: string;
  occurredAt: string;
  producer: string;
  tenantId: string;
  entityId: string;
  schemaVersion: number;
  correlationId: string | null;
};

export type EventPayload = EventPayloadBase & Record<string, unknown>;

export type OutboxEventStatus = "PENDING" | "PROCESSING" | "DONE" | "FAILED";

export type OutboxEvent = {
  id: string;
  tenantId: string;
  eventType: EventType;
  aggregateType: string;
  aggregateId: string;
  payload: EventPayload;
  schemaVersion: number;
  correlationId: string | null;
  occurredAt: Date;
  status: OutboxEventStatus;
  attempts: number;
  availableAt: Date;
  processedAt: Date | null;
  lastError: string | null;
  createdAt: Date;
};

export type EventConsumerHandler = (event: OutboxEvent) => Promise<void> | void;
