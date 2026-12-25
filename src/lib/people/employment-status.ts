import { logUnexpectedError } from "@/lib/platform/logging";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import type { ActorContext } from "@/lib/identity/actor-core";
import { requirePermission } from "@/lib/identity/authorize";
import { assertEmployeeInScope, type ScopeDb } from "@/lib/identity/scope";
import { assertOnboardingActivationGate } from "@/lib/onboarding/activation";
import { createEmploymentEvent } from "@/lib/people/employment-events";
import type { CreateEmploymentEventInput } from "@/lib/people/employment-event-schemas";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError } from "@/lib/platform/errors";
import { dispatchEvents } from "@/lib/platform/outbox";

const TARGET_STATUSES = [
  "PROBATION",
  "ACTIVE",
  "NOTICE_PERIOD",
  "TERMINATED",
  "ARCHIVED",
] as const;
type TargetEmploymentStatus = (typeof TARGET_STATUSES)[number];

const changeEmploymentStatusSchema = z.strictObject({
  status: z.enum(TARGET_STATUSES, { message: "invalid_status" }),
  reason: z
    .string()
    .trim()
    .min(1, "must_not_be_empty")
    .max(500, "too_long")
    .optional(),
  effectiveDate: z.union([z.string(), z.date()]).optional(),
});
export type ChangeEmploymentStatusInput = z.input<
  typeof changeEmploymentStatusSchema
>;

type ChangeEmploymentStatusResult = {
  employeeId: string;
  employmentId: string | null;
  previousStatus: string;
  status: TargetEmploymentStatus;
  statusEffectiveAt: string;
  eventId: string;
  eventStatus: string;
  workflowInstanceId: string | null;
};

function dateKeyInTimeZone(date: Date, timeZone: string): string {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(date);
    const year = parts.find((part) => part.type === "year")?.value;
    const month = parts.find((part) => part.type === "month")?.value;
    const day = parts.find((part) => part.type === "day")?.value;
    if (year && month && day) return `${year}-${month}-${day}`;
  } catch {
    // Fall back to UTC for an unknown timezone.
  }
  return date.toISOString().slice(0, 10);
}

function parseInput(input: ChangeEmploymentStatusInput) {
  const parsed = changeEmploymentStatusSchema.safeParse(input);
  if (!parsed.success) {
    const fields: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path.length > 0 ? issue.path.join(".") : "body";
      if (!fields[key]) fields[key] = issue.message || "invalid_value";
    }
    throw domainError("VALIDATION_FAILED", fields);
  }
  return parsed.data;
}

async function dispatchBestEffort(): Promise<void> {
  try {
    await dispatchEvents();
  } catch (error) {
    logUnexpectedError("people.outbox", error);
  }
}

/**
 * Status transition command (hris.event.create). Thin wrapper over the W1.3
 * createEmploymentEvent pipeline: validates the transition, runs the
 * onboarding activation gate, routes through the EMPLOYMENT_EVENT workflow
 * when it has steps, and applies immediately or schedules via the shared
 * employment event apply logic.
 */
export async function changeEmploymentStatus(
  actor: ActorContext,
  employeeId: string,
  input: ChangeEmploymentStatusInput,
  tx?: Prisma.TransactionClient,
): Promise<ChangeEmploymentStatusResult> {
  if (typeof employeeId !== "string" || employeeId.trim().length === 0) {
    throw domainError("VALIDATION_FAILED", { employeeId: "must_not_be_empty" });
  }
  const parsed = parseInput(input);
  const now = new Date();
  const run = async (
    db: Prisma.TransactionClient,
  ): Promise<ChangeEmploymentStatusResult> => {
    const employee = await db.employee.findUnique({
      where: { id: employeeId },
      select: {
        id: true,
        tenantId: true,
        status: true,
        companyId: true,
        employment: {
          select: {
            id: true,
            status: true,
            company: { select: { timezone: true } },
          },
        },
      },
    });
    if (!employee) throw domainError("NOT_FOUND");
    if (employee.tenantId !== actor.tenantId) {
      throw domainError("TENANT_SCOPE_VIOLATION");
    }
    requirePermission(actor, "hris.event.create", {
      tenantId: employee.tenantId,
      companyId: employee.companyId,
    });
    await assertEmployeeInScope(actor, employee.id, db as unknown as ScopeDb);
    const currentStatus = employee.employment?.status ?? employee.status;
    await assertOnboardingActivationGate(db, {
      tenantId: employee.tenantId,
      employeeId: employee.id,
      companyId: employee.companyId,
      fromStatus: currentStatus,
      toStatus: parsed.status,
    });
    const eventType =
      currentStatus === "PROBATION" && parsed.status === "ACTIVE"
        ? "PROBATION_CONFIRM"
        : "STATUS_CHANGE";
    const effectiveDate =
      parsed.effectiveDate ??
      dateKeyInTimeZone(now, employee.employment?.company?.timezone ?? "UTC");
    const reason =
      parsed.reason ??
      (eventType === "PROBATION_CONFIRM"
        ? "Probation confirmed"
        : `STATUS_CHANGE:${parsed.status}`);
    const payload: CreateEmploymentEventInput =
      eventType === "PROBATION_CONFIRM"
        ? { eventType, effectiveDate, reason }
        : { eventType, effectiveDate, reason, status: parsed.status };
    const created = await createEmploymentEvent(actor, employeeId, payload, db);
    return {
      employeeId: created.employeeId,
      employmentId: employee.employment?.id ?? null,
      previousStatus: currentStatus,
      status: parsed.status,
      statusEffectiveAt: `${created.effectiveDate}T00:00:00.000Z`,
      eventId: created.eventId,
      eventStatus: created.status,
      workflowInstanceId: created.workflowInstanceId,
    };
  };
  if (tx) return run(tx);
  const result = await getPlatformPrisma().$transaction(run);
  await dispatchBestEffort();
  return result;
}
