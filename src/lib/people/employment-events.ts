import { logUnexpectedError } from "@/lib/platform/logging";
import type { Prisma } from "@/generated/prisma/client";
import { writeAudit } from "@/lib/audit/write";
import { isEffective, type ActorContext } from "@/lib/identity/actor-core";
import {
  PermissionError,
  assertTenant,
  requirePermission,
} from "@/lib/identity/authorize";
import { assertEmployeeInScope, type ScopeDb } from "@/lib/identity/scope";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError } from "@/lib/platform/errors";
import { hashRequest, withIdempotency } from "@/lib/platform/idempotency";
import { toJsonValue } from "@/lib/platform/json";
import { dispatchEvents } from "@/lib/platform/outbox";
import {
  getActiveDefinition,
  parseWorkflowDefinitionConfig,
} from "@/lib/workflow/definitions";
import { startWorkflow } from "@/lib/workflow/engine";
import {
  applyEmploymentEvent,
  validateEmploymentEventRequest,
  type EmploymentEventRequest,
} from "@/lib/people/employment-event-apply";
import {
  assertEventDocument,
  isEffectiveDateDue,
  resolveResignationStatus,
  utcDateOnly,
  validateEffectiveDate,
} from "@/lib/people/employment-event-policy";
import {
  cancelEmploymentEventSchema,
  createEmploymentEventSchema,
  type CancelEmploymentEventInput,
  type CancelEmploymentEventParsed,
  type CreateEmploymentEventInput,
  type CreateEmploymentEventParsed,
} from "@/lib/people/employment-event-schemas";
import { serializeEmploymentEvent } from "@/lib/people/employment-event-serializer";
import { employeeModuleError } from "@/lib/people/employee-errors";
import {
  addUtcDays,
  formatDateOnly,
  parseDateOnly,
  requireActorIdentity,
  assertActorWritable,
} from "@/lib/people/org-schemas";

export type EmploymentEventCommandOptions = {
  tx?: Prisma.TransactionClient;
  idempotencyKey?: string;
  scopeKey?: string;
  now?: Date;
};

export type ApplyScheduledEventsOptions = {
  tx?: Prisma.TransactionClient;
  tenantId?: string;
};

export type ApplyScheduledEventsStats = {
  checked: number;
  applied: number;
  failed: number;
};

function splitOptions(
  input?: Prisma.TransactionClient | EmploymentEventCommandOptions,
): EmploymentEventCommandOptions {
  if (!input) return {};
  const candidate = input as EmploymentEventCommandOptions & {
    $queryRaw?: unknown;
    $executeRaw?: unknown;
  };
  if (
    typeof candidate.$queryRaw === "function" ||
    typeof candidate.$executeRaw === "function"
  ) {
    return { tx: input as Prisma.TransactionClient };
  }
  return input as EmploymentEventCommandOptions;
}

function zodFields(
  issues: ReadonlyArray<{ path: PropertyKey[]; message: string }>,
  fallbackKey: string,
): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const issue of issues) {
    const key =
      issue.path.length > 0
        ? issue.path.map((part) => String(part)).join(".")
        : fallbackKey;
    if (fields[key]) continue;
    fields[key] = issue.message.startsWith("validation.")
      ? issue.message
      : "validation.invalid";
  }
  return fields;
}

function parseCreateInput(
  input: CreateEmploymentEventInput,
): CreateEmploymentEventParsed {
  const parsed = createEmploymentEventSchema.safeParse(input);
  if (!parsed.success) {
    throw domainError(
      "VALIDATION_FAILED",
      zodFields(parsed.error.issues, "body"),
    );
  }
  return parsed.data;
}

function parseCancelInput(
  input: CancelEmploymentEventInput | undefined,
): CancelEmploymentEventParsed {
  const parsed = cancelEmploymentEventSchema.safeParse(input ?? {});
  if (!parsed.success) {
    throw domainError(
      "VALIDATION_FAILED",
      zodFields(parsed.error.issues, "body"),
    );
  }
  return parsed.data;
}

function toRequestDate(
  value: string | Date | null | undefined,
  field: string,
): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  return formatDateOnly(parseDateOnly(value, field));
}

function buildEventRequest(
  parsed: CreateEmploymentEventParsed,
): EmploymentEventRequest {
  switch (parsed.eventType) {
    case "PROMOTION":
      return { positionId: parsed.positionId };
    case "TRANSFER":
      return { orgUnitId: parsed.orgUnitId };
    case "MANAGER_CHANGE":
      return {
        managerEmployeeId: parsed.managerEmployeeId,
        ...(parsed.note !== undefined ? { note: parsed.note } : {}),
      };
    case "COMPANY_CHANGE":
      return {
        companyId: parsed.companyId,
        orgUnitId: parsed.orgUnitId,
        positionId: parsed.positionId,
        ...(parsed.employmentTypeId
          ? { employmentTypeId: parsed.employmentTypeId }
          : {}),
      };
    case "CONTRACT_CHANGE": {
      const request: EmploymentEventRequest = {};
      const contractEndDate = toRequestDate(
        parsed.contractEndDate,
        "contractEndDate",
      );
      if (contractEndDate !== undefined) {
        request.contractEndDate = contractEndDate;
      }
      const endDate = toRequestDate(parsed.endDate, "endDate");
      if (endDate !== undefined) request.endDate = endDate;
      const probationEndDate = toRequestDate(
        parsed.probationEndDate,
        "probationEndDate",
      );
      if (probationEndDate !== undefined) {
        request.probationEndDate = probationEndDate;
      }
      if (parsed.contractMetadata !== undefined) {
        request.contractMetadata = parsed.contractMetadata ?? null;
      }
      return request;
    }
    case "STATUS_CHANGE":
      return { status: parsed.status };
    case "RESIGNATION":
      return { status: resolveResignationStatus(parsed.status) };
    case "PROBATION_CONFIRM":
      return {};
    default:
      return {};
  }
}

async function assertDocumentUsable(
  tx: Prisma.TransactionClient,
  tenantId: string,
  documentId: string | null | undefined,
): Promise<void> {
  if (typeof documentId !== "string" || documentId.trim().length === 0) return;
  const document = await tx.document.findFirst({
    where: { id: documentId.trim(), tenantId },
    select: { id: true, archivedAt: true },
  });
  if (!document) {
    throw domainError("VALIDATION_FAILED", { documentId: "not_found" });
  }
  if (document.archivedAt) {
    throw domainError("VALIDATION_FAILED", { documentId: "archived" });
  }
}

async function dispatchEventsBestEffort(): Promise<void> {
  try {
    await dispatchEvents();
  } catch (error) {
    logUnexpectedError("people.outbox", error);
  }
}

async function runMutation<T>(
  actor: ActorContext,
  defaultScopeKey: string,
  payload: unknown,
  rawOptions:
    Prisma.TransactionClient | EmploymentEventCommandOptions | undefined,
  run: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  const options = splitOptions(rawOptions);
  if (options.tx) return run(options.tx);
  const prisma = getPlatformPrisma();
  if (options.idempotencyKey !== undefined) {
    const key = options.idempotencyKey.trim();
    if (!key) {
      throw domainError("VALIDATION_FAILED", {
        idempotencyKey: "must_not_be_empty",
      });
    }
    const result = await withIdempotency(
      prisma,
      {
        tenantId: actor.tenantId,
        scopeKey: options.scopeKey ?? defaultScopeKey,
        key,
        requestHash: hashRequest(payload),
      },
      async (tx) => {
        const body = await run(tx);
        return { status: 201, body };
      },
    );
    await dispatchEventsBestEffort();
    return result.body;
  }
  const body = await prisma.$transaction(run);
  await dispatchEventsBestEffort();
  return body;
}

/**
 * Generic employment event command. Validates the effective date, document
 * requirement and type-specific references, creates an EmploymentEvent, and
 * either starts an EMPLOYMENT_EVENT workflow (steps > 0), applies immediately
 * (due date, zero steps), or leaves it SCHEDULED for the scheduled job.
 */
export async function createEmploymentEvent(
  actor: ActorContext,
  employeeId: string,
  input: CreateEmploymentEventInput,
  txOrOptions?: Prisma.TransactionClient | EmploymentEventCommandOptions,
): Promise<ReturnType<typeof serializeEmploymentEvent>> {
  requireActorIdentity(actor);
  assertActorWritable(actor);
  if (typeof employeeId !== "string" || employeeId.trim().length === 0) {
    throw domainError("VALIDATION_FAILED", {
      employeeId: "validation.required",
    });
  }
  const parsed = parseCreateInput(input);
  const now = splitOptions(txOrOptions).now ?? new Date();
  const rawEffectiveDate = parseDateOnly(parsed.effectiveDate, "effectiveDate");
  assertEventDocument(parsed.eventType, parsed.documentId);
  const documentId =
    typeof parsed.documentId === "string" && parsed.documentId.trim().length > 0
      ? parsed.documentId.trim()
      : null;
  const request = buildEventRequest(parsed);
  return runMutation(
    actor,
    "POST /api/v1/employees/events",
    input,
    txOrOptions,
    async (tx) => {
      const employee = await tx.employee.findUnique({
        where: { id: employeeId },
        include: {
          employment: {
            include: { company: { select: { timezone: true } } },
          },
        },
      });
      if (!employee) throw domainError("NOT_FOUND");
      assertTenant(actor, employee.tenantId);
      requirePermission(actor, "hris.event.create", {
        tenantId: employee.tenantId,
        companyId: employee.companyId,
      });
      await assertEmployeeInScope(actor, employee.id, tx as unknown as ScopeDb);
      if (!employee.employment) throw domainError("NOT_FOUND");
      const timezone =
        employee.employment.company?.timezone ??
        (
          await tx.tenant.findUnique({
            where: { id: employee.tenantId },
            select: { defaultTimezone: true },
          })
        )?.defaultTimezone ??
        null;
      const effectiveDate = validateEffectiveDate(
        rawEffectiveDate,
        now,
        timezone,
      );
      await assertDocumentUsable(tx, employee.tenantId, documentId);
      let crossTenantTarget: { tenantId: string; companyId: string } | null =
        null;
      if (parsed.eventType === "COMPANY_CHANGE" && parsed.companyId) {
        const targetCompany = await tx.company.findFirst({
          where: { id: parsed.companyId },
          select: { id: true, tenantId: true, groupId: true },
        });
        if (!targetCompany) {
          throw domainError("VALIDATION_FAILED", {
            companyId: "invalid_or_inactive",
          });
        }
        if (targetCompany.tenantId !== actor.tenantId) {
          const hasGroupScope = (actor.scopes ?? []).some(
            (scope) => scope.scopeType === "GROUP" && isEffective(scope, now),
          );
          const actorTenant = await tx.tenant.findUnique({
            where: { id: actor.tenantId },
            select: { groupId: true },
          });
          const sameGroup =
            actorTenant !== null &&
            actorTenant.groupId === targetCompany.groupId;
          const targetInCompanies = (actor.companyIds ?? []).includes(
            targetCompany.id,
          );
          if (!hasGroupScope || !sameGroup || !targetInCompanies) {
            throw new PermissionError(
              "TENANT_SCOPE_VIOLATION",
              "Cross-tenant company change requires GROUP scope within the same group and target company scope.",
            );
          }
          requirePermission(actor, "hris.event.create", {
            tenantId: actor.tenantId,
          });
          crossTenantTarget = {
            tenantId: targetCompany.tenantId,
            companyId: targetCompany.id,
          };
        } else {
          requirePermission(actor, "hris.event.create", {
            tenantId: targetCompany.tenantId,
            companyId: targetCompany.id,
          });
        }
      }
      // Defense-in-depth per the W1.4 ruling: creation-time gate checks are
      // intentionally repeated at apply time using the same shared
      // assertOnboardingActivationGate helper; every path fails closed.
      await validateEmploymentEventRequest(tx, {
        eventType: parsed.eventType,
        employeeId: employee.id,
        employment: employee.employment,
        request,
        checkOnboardingGate: true,
      });
      const definition = await getActiveDefinition(
        "EMPLOYMENT_EVENT",
        actor.tenantId,
        tx,
      );
      const hasSteps = definition
        ? parseWorkflowDefinitionConfig(definition.config).steps.length > 0
        : false;
      let event = await tx.employmentEvent.create({
        data: {
          tenantId: employee.tenantId,
          employeeId: employee.id,
          eventType: parsed.eventType,
          effectiveDate,
          reason: parsed.reason,
          afterSnapshot: toJsonValue({ request }),
          documentId,
          status: "PENDING_APPROVAL",
          createdBy: actor.userId,
        },
      });
      await writeAudit(tx, {
        ctx: actor,
        tenantId: employee.tenantId,
        companyId: employee.companyId,
        action: "EMPLOYMENT_EVENT_CREATED",
        entityType: "EmploymentEvent",
        entityId: event.id,
        after: {
          eventId: event.id,
          employeeId: employee.id,
          eventType: event.eventType,
          effectiveDate: formatDateOnly(effectiveDate),
          reason: event.reason,
          documentId: event.documentId,
          status: event.status,
          request,
        },
      });
      if (crossTenantTarget) {
        await writeAudit(tx, {
          ctx: actor,
          tenantId: crossTenantTarget.tenantId,
          companyId: crossTenantTarget.companyId,
          action: "EMPLOYMENT_EVENT_CREATED",
          entityType: "EmploymentEvent",
          entityId: event.id,
          after: {
            eventId: event.id,
            employeeId: employee.id,
            eventType: event.eventType,
            effectiveDate: formatDateOnly(effectiveDate),
            reason: event.reason,
            documentId: event.documentId,
            status: event.status,
            request,
            crossTenant: true,
            sourceTenantId: actor.tenantId,
          },
        });
      }
      if (hasSteps) {
        const instance = await startWorkflow(
          actor,
          {
            type: "EMPLOYMENT_EVENT",
            entityType: "EmploymentEvent",
            entityId: event.id,
            payload: {
              employmentEventId: event.id,
              employeeId: employee.id,
              eventType: event.eventType,
              effectiveDate: formatDateOnly(effectiveDate),
            },
            companyId: employee.companyId,
          },
          { tx, now },
        );
        event = await tx.employmentEvent.update({
          where: { id: event.id },
          data: { workflowInstanceId: instance.id },
        });
      } else if (isEffectiveDateDue(effectiveDate, now, timezone)) {
        event = await applyEmploymentEvent(tx, {
          event,
          actor,
          appliedAt: now,
        });
      } else {
        event = await tx.employmentEvent.update({
          where: { id: event.id },
          data: { status: "SCHEDULED" },
        });
      }
      return serializeEmploymentEvent(event);
    },
  );
}

/**
 * Cancels a PENDING_APPROVAL or SCHEDULED employment event before it is
 * applied, cancelling any linked workflow instance as well.
 */
export async function cancelEmploymentEvent(
  actor: ActorContext,
  employeeId: string,
  eventId: string,
  input?: CancelEmploymentEventInput,
  txOrOptions?: Prisma.TransactionClient | EmploymentEventCommandOptions,
): Promise<ReturnType<typeof serializeEmploymentEvent>> {
  requireActorIdentity(actor);
  assertActorWritable(actor);
  if (typeof employeeId !== "string" || employeeId.trim().length === 0) {
    throw domainError("VALIDATION_FAILED", {
      employeeId: "validation.required",
    });
  }
  if (typeof eventId !== "string" || eventId.trim().length === 0) {
    throw domainError("VALIDATION_FAILED", { eventId: "validation.required" });
  }
  const parsed = parseCancelInput(input);
  const now = splitOptions(txOrOptions).now ?? new Date();
  const reason =
    typeof parsed.reason === "string" && parsed.reason.trim().length > 0
      ? parsed.reason.trim()
      : null;
  return runMutation(
    actor,
    `POST /api/v1/employees/${employeeId}/events/${eventId}/cancel`,
    { eventId, ...(input ?? {}) },
    txOrOptions,
    async (tx) => {
      const event = await tx.employmentEvent.findUnique({
        where: { id: eventId },
      });
      if (!event) throw domainError("NOT_FOUND");
      assertTenant(actor, event.tenantId);
      if (event.employeeId !== employeeId) throw domainError("NOT_FOUND");
      const employee = await tx.employee.findFirst({
        where: { id: event.employeeId, tenantId: event.tenantId },
        select: { id: true, companyId: true },
      });
      if (!employee) throw domainError("NOT_FOUND");
      requirePermission(actor, "hris.event.create", {
        tenantId: event.tenantId,
        companyId: employee.companyId,
      });
      await assertEmployeeInScope(actor, employee.id, tx as unknown as ScopeDb);
      if (event.status !== "PENDING_APPROVAL" && event.status !== "SCHEDULED") {
        throw employeeModuleError(
          "CONFLICT_STATE",
          409,
          { status: "not_cancellable" },
          "Only pending or scheduled employment events can be cancelled.",
        );
      }
      if (event.workflowInstanceId) {
        const instance = await tx.workflowInstance.findFirst({
          where: { id: event.workflowInstanceId, tenantId: event.tenantId },
        });
        if (
          instance &&
          (instance.status === "SUBMITTED" || instance.status === "IN_REVIEW")
        ) {
          await tx.workflowTask.updateMany({
            where: { instanceId: instance.id, status: "PENDING" },
            data: { status: "CANCELLED" },
          });
          const cancelled = await tx.workflowInstance.update({
            where: { id: instance.id },
            data: { status: "CANCELLED", cancelledAt: now },
          });
          await tx.approvalAction.create({
            data: {
              tenantId: instance.tenantId,
              instanceId: instance.id,
              taskId: null,
              actorUserId: actor.userId,
              action: "CANCEL",
              comment: reason ?? "Employment event cancelled.",
              metadata: toJsonValue({
                compensating: false,
                previousStatus: instance.status,
                employmentEventId: event.id,
              }),
            },
          });
          await writeAudit(tx, {
            ctx: actor,
            tenantId: instance.tenantId,
            companyId: instance.companyId,
            action: "WORKFLOW_TRANSITIONED",
            entityType: "WorkflowInstance",
            entityId: instance.id,
            before: { status: instance.status },
            after: { status: cancelled.status, action: "CANCEL" },
            reason: reason ?? "employment_event_cancelled",
          });
        }
      }
      const updated = await tx.employmentEvent.update({
        where: { id: event.id },
        data: { status: "CANCELLED" },
      });
      await writeAudit(tx, {
        ctx: actor,
        tenantId: event.tenantId,
        companyId: employee.companyId,
        action: "EMPLOYMENT_EVENT_CANCELLED",
        entityType: "EmploymentEvent",
        entityId: event.id,
        before: { status: event.status },
        after: { status: "CANCELLED" },
        reason,
      });
      return serializeEmploymentEvent(updated);
    },
  );
}

function scheduledJobActor(event: {
  tenantId: string;
  createdBy: string;
}): ActorContext {
  return {
    userId: event.createdBy,
    tenantId: event.tenantId,
    companyIds: [],
    permissions: new Set(),
    scopes: [],
    impersonation: null,
    requestId: "employment.applyScheduledEvents",
  };
}

/**
 * Applies SCHEDULED employment events whose effective date has arrived.
 * Each event is applied in its own transaction on the production path and in
 * the caller's transaction when one is supplied (tests).
 */
export async function runApplyScheduledEventsJob(
  now: Date = new Date(),
  options: ApplyScheduledEventsOptions = {},
): Promise<ApplyScheduledEventsStats> {
  const candidateThrough = addUtcDays(utcDateOnly(now), 1);
  const db = options.tx ?? getPlatformPrisma();
  const events = await db.employmentEvent.findMany({
    where: {
      status: "SCHEDULED",
      effectiveDate: { lte: candidateThrough },
      ...(options.tenantId ? { tenantId: options.tenantId } : {}),
    },
    include: {
      tenant: { select: { defaultTimezone: true } },
      employee: {
        select: {
          employment: {
            select: { company: { select: { timezone: true } } },
          },
        },
      },
    },
    orderBy: [{ effectiveDate: "asc" }, { createdAt: "asc" }],
  });
  const dueEvents = events.filter((event) => {
    const timezone =
      event.employee?.employment?.company?.timezone ??
      event.tenant?.defaultTimezone ??
      null;
    return isEffectiveDateDue(event.effectiveDate, now, timezone);
  });
  const stats: ApplyScheduledEventsStats = {
    checked: dueEvents.length,
    applied: 0,
    failed: 0,
  };
  for (const event of dueEvents) {
    const actor = scheduledJobActor(event);
    if (options.tx) {
      try {
        const fresh = await options.tx.employmentEvent.findFirst({
          where: {
            id: event.id,
            tenantId: event.tenantId,
            status: "SCHEDULED",
          },
        });
        if (!fresh) continue;
        await applyEmploymentEvent(options.tx, {
          event: fresh,
          actor,
          appliedAt: now,
        });
        stats.applied += 1;
      } catch {
        stats.failed += 1;
      }
      continue;
    }
    try {
      const applied = await getPlatformPrisma().$transaction(async (tx) => {
        const fresh = await tx.employmentEvent.findFirst({
          where: {
            id: event.id,
            tenantId: event.tenantId,
            status: "SCHEDULED",
          },
        });
        if (!fresh) return false;
        await applyEmploymentEvent(tx, {
          event: fresh,
          actor,
          appliedAt: now,
        });
        return true;
      });
      if (applied) stats.applied += 1;
    } catch {
      stats.failed += 1;
    }
  }
  return stats;
}

export { applyEmploymentEvent };
