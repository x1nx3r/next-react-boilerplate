import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { writeAudit } from "@/lib/audit/write";
import type { ActorContext } from "@/lib/identity/actor-core";
import { requirePermission } from "@/lib/identity/authorize";
import { assertEmployeeInScope, type ScopeDb } from "@/lib/identity/scope";
import { assertOnboardingActivationGate } from "@/lib/onboarding/activation";
import {
  applyEmploymentEvent,
  dateKeyForEmployment,
  resolveEmploymentTimezone,
  todayDateForEmployment,
} from "@/lib/people/employment-events";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError } from "@/lib/platform/errors";
import { toJsonValue } from "@/lib/platform/json";
import { dispatchEvents } from "@/lib/platform/outbox";
import {
  getActiveDefinition,
  parseWorkflowDefinitionConfig,
} from "@/lib/workflow/definitions";
import { startWorkflow } from "@/lib/workflow/engine";

const TARGET_STATUSES = [
  "PROBATION",
  "ACTIVE",
  "NOTICE_PERIOD",
  "TERMINATED",
  "ARCHIVED",
] as const;
type TargetEmploymentStatus = (typeof TARGET_STATUSES)[number];

const TRANSITIONS: Record<string, readonly string[]> = {
  PREBOARDING: ["PROBATION", "ACTIVE"],
  PROBATION: ["ACTIVE", "NOTICE_PERIOD", "TERMINATED"],
  ACTIVE: ["NOTICE_PERIOD", "TERMINATED"],
  NOTICE_PERIOD: ["TERMINATED", "ACTIVE"],
  TERMINATED: ["ARCHIVED"],
  ARCHIVED: [],
};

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

function assertWritable(actor: ActorContext): void {
  if (actor?.impersonation?.mode === "READ_ONLY") {
    throw domainError(
      "FORBIDDEN_SCOPE",
      undefined,
      "Read-only impersonation cannot change employment status.",
    );
  }
}

function normalizeEffectiveDate(
  value: Date | string | undefined,
  timeZone: string,
  now: Date,
): Date {
  if (value === undefined) {
    return todayDateForEmployment(timeZone, now);
  }
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) {
      throw domainError("VALIDATION_FAILED", {
        effectiveDate: "must_be_a_date",
      });
    }
    return new Date(
      Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate()),
    );
  }
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const [year, month, day] = trimmed.split("-").map(Number);
    const parsed = new Date(Date.UTC(year, month - 1, day));
    if (
      parsed.getUTCFullYear() !== year ||
      parsed.getUTCMonth() !== month - 1 ||
      parsed.getUTCDate() !== day
    ) {
      throw domainError("VALIDATION_FAILED", {
        effectiveDate: "must_be_a_date",
      });
    }
    return parsed;
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    throw domainError("VALIDATION_FAILED", {
      effectiveDate: "must_be_a_date",
    });
  }
  return new Date(
    Date.UTC(
      parsed.getUTCFullYear(),
      parsed.getUTCMonth(),
      parsed.getUTCDate(),
    ),
  );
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
    console.error("[people] outbox dispatch failed", error);
  }
}

/**
 * Status transition command (hris.event.create). Validates the employment
 * state machine, runs the onboarding activation gate for PREBOARDING ->
 * PROBATION/ACTIVE, records an EmploymentEvent, routes it through the active
 * EMPLOYMENT_EVENT workflow when it has steps (PENDING_APPROVAL + workflow
 * instance) and otherwise applies/schedules it immediately via
 * applyEmploymentEvent (future-dated events stay SCHEDULED until the
 * employment.applyScheduledEvents job runs on their effective date).
 */
export async function changeEmploymentStatus(
  actor: ActorContext,
  employeeId: string,
  input: ChangeEmploymentStatusInput,
  tx?: Prisma.TransactionClient,
): Promise<ChangeEmploymentStatusResult> {
  assertWritable(actor);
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
      include: {
        employment: {
          select: {
            id: true,
            status: true,
            statusEffectiveAt: true,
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
    const allowed = TRANSITIONS[currentStatus] ?? [];
    if (!allowed.includes(parsed.status)) {
      throw domainError("CONFLICT_STATE", { status: "invalid_transition" });
    }
    await assertOnboardingActivationGate(db, {
      tenantId: employee.tenantId,
      employeeId: employee.id,
      companyId: employee.companyId,
      fromStatus: currentStatus,
      toStatus: parsed.status,
    });
    const timezone = await resolveEmploymentTimezone(
      db,
      employee.tenantId,
      employee.companyId,
    );
    const effectiveDate = normalizeEffectiveDate(
      parsed.effectiveDate,
      timezone,
      now,
    );
    const futureDated =
      effectiveDate.toISOString().slice(0, 10) >
      dateKeyForEmployment(now, timezone);
    const definition = await getActiveDefinition(
      "EMPLOYMENT_EVENT",
      actor.tenantId,
      db,
    );
    const approvalRequired = definition
      ? parseWorkflowDefinitionConfig(definition.config).steps.length > 0
      : false;
    const eventType =
      currentStatus === "PROBATION" && parsed.status === "ACTIVE"
        ? "PROBATION_CONFIRM"
        : "STATUS_CHANGE";
    const reason = parsed.reason ?? `${eventType}:${parsed.status}`;
    const initialEventStatus =
      approvalRequired || !futureDated ? "PENDING_APPROVAL" : "SCHEDULED";
    const timelineEvent = await db.employmentEvent.create({
      data: {
        tenantId: employee.tenantId,
        employeeId: employee.id,
        eventType,
        effectiveDate,
        reason,
        beforeSnapshot: toJsonValue({
          status: currentStatus,
          statusEffectiveAt:
            employee.employment?.statusEffectiveAt?.toISOString() ??
            employee.statusEffectiveAt.toISOString(),
        }),
        afterSnapshot: toJsonValue({
          status: parsed.status,
          statusEffectiveAt: effectiveDate.toISOString(),
        }),
        status: initialEventStatus,
        createdBy: actor.userId,
        appliedAt: null,
      },
    });
    await writeAudit(db, {
      ctx: actor,
      companyId: employee.companyId,
      action: "EMPLOYMENT_EVENT_CREATED",
      entityType: "EmploymentEvent",
      entityId: timelineEvent.id,
      after: {
        employeeId: employee.id,
        eventType,
        effectiveDate: effectiveDate.toISOString(),
        status: initialEventStatus,
        workflowRequired: approvalRequired,
      },
    });
    if (approvalRequired) {
      const started = await startWorkflow(
        actor,
        {
          type: "EMPLOYMENT_EVENT",
          entityType: "EmploymentEvent",
          entityId: timelineEvent.id,
          payload: {
            employmentEventId: timelineEvent.id,
            employeeId: employee.id,
            eventType,
            effectiveDate: effectiveDate.toISOString(),
            status: parsed.status,
            reason,
          },
          companyId: employee.companyId,
        },
        { tx: db, now },
      );
      await db.employmentEvent.update({
        where: { id: timelineEvent.id },
        data: { workflowInstanceId: started.id },
      });
      return {
        employeeId: employee.id,
        employmentId: employee.employment?.id ?? null,
        previousStatus: currentStatus,
        status: parsed.status,
        statusEffectiveAt: effectiveDate.toISOString(),
        eventId: timelineEvent.id,
        eventStatus: "PENDING_APPROVAL",
        workflowInstanceId: started.id,
      };
    }
    if (futureDated) {
      return {
        employeeId: employee.id,
        employmentId: employee.employment?.id ?? null,
        previousStatus: currentStatus,
        status: parsed.status,
        statusEffectiveAt: effectiveDate.toISOString(),
        eventId: timelineEvent.id,
        eventStatus: "SCHEDULED",
        workflowInstanceId: null,
      };
    }
    const applied = await applyEmploymentEvent(
      db,
      timelineEvent.id,
      actor,
      now,
    );
    return {
      employeeId: employee.id,
      employmentId: employee.employment?.id ?? null,
      previousStatus: currentStatus,
      status: parsed.status,
      statusEffectiveAt: effectiveDate.toISOString(),
      eventId: applied.id,
      eventStatus: applied.status,
      workflowInstanceId: applied.workflowInstanceId,
    };
  };
  if (tx) return run(tx);
  const result = await getPlatformPrisma().$transaction(run);
  await dispatchBestEffort();
  return result;
}
