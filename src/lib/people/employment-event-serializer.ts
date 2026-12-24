import type { EmploymentEvent } from "@/generated/prisma/client";
import { formatDateOnly } from "@/lib/people/org-schemas";

export type SerializedEmploymentEvent = {
  eventId: string;
  employeeId: string;
  eventType: string;
  effectiveDate: string;
  reason: string;
  status: string;
  beforeSnapshot: unknown;
  afterSnapshot: unknown;
  documentId: string | null;
  workflowInstanceId: string | null;
  createdBy: string;
  appliedAt: string | null;
  createdAt: string;
};

export function serializeEmploymentEvent(
  row: EmploymentEvent,
): SerializedEmploymentEvent {
  return {
    eventId: row.id,
    employeeId: row.employeeId,
    eventType: row.eventType,
    effectiveDate: formatDateOnly(row.effectiveDate),
    reason: row.reason,
    status: row.status,
    beforeSnapshot: row.beforeSnapshot ?? null,
    afterSnapshot: row.afterSnapshot ?? null,
    documentId: row.documentId,
    workflowInstanceId: row.workflowInstanceId,
    createdBy: row.createdBy,
    appliedAt: row.appliedAt ? row.appliedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}
