import type { Prisma, WorkflowInstance } from "@/generated/prisma/client";
import type { ActorContext } from "@/lib/identity/actor-core";
import { writeAudit } from "@/lib/audit/write";
import { getConfig } from "@/lib/platform/config";
import { domainError } from "@/lib/platform/errors";
import { enqueueEvent } from "@/lib/platform/outbox";
import { notify } from "@/lib/notifications/notify";
import {
  consumeLeaveBalance,
  releaseLeaveBalance,
} from "@/lib/attendance/leave-balances";
import { roundLeaveAmount, toLeaveNumber } from "@/lib/attendance/leave-calc";
import {
  computeLeaveDateCalculation,
  formatCalendarDate,
  normalizeLeaveHolidays,
  normalizeWorkingWeek,
  parseCalendarDate,
} from "@/lib/attendance/leave-request-policy";
import { lockAttendanceDay } from "@/lib/attendance/day";
import { dateOnlyStringFromUtcDate } from "@/lib/attendance/time";
import type { CompletionHandlerContext } from "@/lib/workflow/completion";

async function lockLeaveRequest(
  tx: Prisma.TransactionClient,
  requestId: string,
): Promise<void> {
  const raw = tx as unknown as { $queryRawUnsafe?: unknown };
  if (typeof raw.$queryRawUnsafe !== "function") return;
  await tx.$queryRawUnsafe(
    "SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2))::text",
    "leave_request",
    requestId,
  );
}
type LeaveRequestWithType = Prisma.LeaveRequestGetPayload<{
  include: { leaveType: true };
}>;

export type LeaveRequestAllocation = { periodYear: number; days: number };

type LeaveRequestWorkflowPayload = {
  requestId?: string;
  employeeId?: string;
  leaveTypeId?: string;
  daysRequested?: number;
  allocations?: LeaveRequestAllocation[];
  leaveDates?: string[];
  timezone?: string;
};

function parsePayload(raw: unknown): LeaveRequestWorkflowPayload {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  return raw as LeaveRequestWorkflowPayload;
}

function parseAllocations(value: unknown): LeaveRequestAllocation[] {
  if (!Array.isArray(value)) return [];
  const allocations: LeaveRequestAllocation[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const record = item as Record<string, unknown>;
    const periodYear = record.periodYear;
    const days = record.days;
    if (
      typeof periodYear !== "number" ||
      !Number.isInteger(periodYear) ||
      periodYear < 2000 ||
      periodYear > 2100
    ) {
      continue;
    }
    if (
      typeof days !== "number" ||
      !Number.isFinite(days) ||
      days <= 0 ||
      days > 1000
    ) {
      continue;
    }
    allocations.push({
      periodYear,
      days: roundLeaveAmount(days),
    });
  }
  allocations.sort((a, b) => a.periodYear - b.periodYear);
  return allocations;
}

type ExpectedLeaveSchedule = {
  days: number;
  leaveDates: string[];
  allocations: LeaveRequestAllocation[];
};

async function expectedLeaveSchedule(
  tx: Prisma.TransactionClient,
  request: LeaveRequestWithType,
  companyId: string | null,
): Promise<ExpectedLeaveSchedule> {
  const daysRequested = roundLeaveAmount(toLeaveNumber(request.daysRequested));
  const startText = formatCalendarDate(request.startDate);
  const endText = formatCalendarDate(request.endDate);
  if (request.leaveType.unit === "HOUR") {
    return {
      days: daysRequested,
      leaveDates: [startText],
      allocations: [
        {
          periodYear: request.startDate.getUTCFullYear(),
          days: daysRequested,
        },
      ],
    };
  }
  const [workingWeekValue, holidaysValue] = await Promise.all([
    getConfig<unknown>(
      request.tenantId,
      companyId,
      "EMPLOYMENT",
      "working_week",
      tx,
    ),
    getConfig<unknown>(
      request.tenantId,
      companyId,
      "ATTENDANCE",
      "holidays",
      tx,
    ),
  ]);
  const calc = computeLeaveDateCalculation({
    startDate: request.startDate,
    endDate: request.endDate,
    workingWeek: normalizeWorkingWeek(workingWeekValue),
    holidays: normalizeLeaveHolidays(holidaysValue),
    unit: "DAY",
    halfDay: daysRequested === 0.5 && startText === endText,
  });
  if (calc.daysRequested > 0) {
    return {
      days: calc.daysRequested,
      leaveDates: calc.leaveDates.map(formatCalendarDate),
      allocations: calc.perYear,
    };
  }
  return {
    days: daysRequested,
    leaveDates: [startText],
    allocations: [
      {
        periodYear: request.startDate.getUTCFullYear(),
        days: daysRequested,
      },
    ],
  };
}

async function resolveAllocations(
  tx: Prisma.TransactionClient,
  request: LeaveRequestWithType,
  payload: LeaveRequestWorkflowPayload,
  companyId: string | null,
): Promise<LeaveRequestAllocation[]> {
  const daysRequested = roundLeaveAmount(toLeaveNumber(request.daysRequested));
  const startYear = request.startDate.getUTCFullYear();
  const endYear = request.endDate.getUTCFullYear();
  const parsed = parseAllocations(payload.allocations).filter(
    (entry) => entry.periodYear >= startYear && entry.periodYear <= endYear,
  );
  if (parsed.length > 0) {
    const total = roundLeaveAmount(
      parsed.reduce((sum, entry) => sum + entry.days, 0),
    );
    if (Math.abs(total - daysRequested) < 0.005) return parsed;
  }
  const expected = await expectedLeaveSchedule(tx, request, companyId);
  if (Math.abs(expected.days - daysRequested) < 0.005) {
    return expected.allocations;
  }
  return [
    {
      periodYear: startYear,
      days: daysRequested,
    },
  ];
}
function resolveRequestCompanyId(
  tx: Prisma.TransactionClient,
  request: LeaveRequestWithType,
  companyId: string | null | undefined,
): Promise<string | null> {
  if (companyId) return Promise.resolve(companyId);
  return tx.employee
    .findUnique({
      where: { id: request.employeeId },
      select: { companyId: true },
    })
    .then((employee) => employee?.companyId ?? null);
}
async function resolveRequestTimezone(
  tx: Prisma.TransactionClient,
  request: LeaveRequestWithType,
): Promise<string> {
  const employee = await tx.employee.findUnique({
    where: { id: request.employeeId },
    select: {
      company: { select: { timezone: true } },
      tenant: { select: { defaultTimezone: true } },
    },
  });
  return (
    employee?.company?.timezone ??
    employee?.tenant?.defaultTimezone ??
    "Asia/Jakarta"
  );
}
function parseLeaveDateStrings(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  for (const item of value) {
    const parsed = parseCalendarDate(item);
    if (parsed) seen.add(formatCalendarDate(parsed));
  }
  return [...seen].sort();
}
async function resolveLeaveDateStrings(
  tx: Prisma.TransactionClient,
  request: LeaveRequestWithType,
  payload: LeaveRequestWorkflowPayload,
  companyId: string | null,
): Promise<string[]> {
  const startText = formatCalendarDate(request.startDate);
  const endText = formatCalendarDate(request.endDate);
  const fromPayload = parseLeaveDateStrings(payload.leaveDates).filter(
    (dateText) => dateText >= startText && dateText <= endText,
  );
  if (fromPayload.length > 0) return fromPayload;
  const expected = await expectedLeaveSchedule(tx, request, companyId);
  return expected.leaveDates;
}
async function findBalance(
  tx: Prisma.TransactionClient,
  request: LeaveRequestWithType,
  periodYear: number,
) {
  return tx.leaveBalance.findUnique({
    where: {
      employeeId_leaveTypeId_periodYear: {
        employeeId: request.employeeId,
        leaveTypeId: request.leaveTypeId,
        periodYear,
      },
    },
  });
}

async function releasePendingAllocations(
  tx: Prisma.TransactionClient,
  request: LeaveRequestWithType,
  allocations: readonly LeaveRequestAllocation[],
  reason: string,
): Promise<void> {
  for (const allocation of allocations) {
    const balance = await findBalance(tx, request, allocation.periodYear);
    if (!balance) continue;
    if (toLeaveNumber(balance.pending) + 1e-9 < allocation.days) continue;
    await releaseLeaveBalance(tx, {
      balanceId: balance.id,
      days: allocation.days,
      from: "PENDING",
      reason,
      referenceType: "LEAVE_REQUEST",
      referenceId: request.id,
    });
  }
}

async function releaseUsedAllocations(
  tx: Prisma.TransactionClient,
  request: LeaveRequestWithType,
  allocations: readonly LeaveRequestAllocation[],
  reason: string,
): Promise<void> {
  for (const allocation of allocations) {
    const balance = await findBalance(tx, request, allocation.periodYear);
    if (!balance) continue;
    if (toLeaveNumber(balance.used) + 1e-9 < allocation.days) continue;
    await releaseLeaveBalance(tx, {
      balanceId: balance.id,
      days: allocation.days,
      from: "USED",
      reason,
      referenceType: "LEAVE_REQUEST",
      referenceId: request.id,
    });
  }
}

async function reverseDayProjection(
  tx: Prisma.TransactionClient,
  input: {
    request: LeaveRequestWithType;
    dateText: string;
    companyId: string | null;
  },
): Promise<void> {
  const workDate = parseCalendarDate(input.dateText);
  if (!workDate) return;
  await lockAttendanceDay(
    tx,
    input.request.tenantId,
    input.request.employeeId,
    dateOnlyStringFromUtcDate(workDate),
  );
  const otherApproved = await tx.leaveRequest.findFirst({
    where: {
      tenantId: input.request.tenantId,
      employeeId: input.request.employeeId,
      id: { not: input.request.id },
      status: { in: ["APPROVED", "COMPLETED"] },
      startDate: { lte: workDate },
      endDate: { gte: workDate },
    },
    select: { id: true },
  });
  if (otherApproved) return;
  const day = await tx.attendanceDay.findUnique({
    where: {
      employeeId_workDate: {
        employeeId: input.request.employeeId,
        workDate,
      },
    },
  });
  if (!day) return;
  if (day.clockInAt || day.clockOutAt) {
    await tx.attendanceDay.update({
      where: { id: day.id },
      data: {
        dayStatus: day.lateMinutes > 0 ? "LATE" : "PRESENT",
        computedAt: new Date(),
        version: { increment: 1 },
      },
    });
    return;
  }
  const holidaysValue = await getConfig<unknown>(
    input.request.tenantId,
    input.companyId,
    "ATTENDANCE",
    "holidays",
    tx,
  );
  const holidays = normalizeLeaveHolidays(holidaysValue);
  if (holidays.includes(input.dateText)) {
    await tx.attendanceDay.update({
      where: { id: day.id },
      data: {
        dayStatus: "HOLIDAY",
        computedAt: new Date(),
        version: { increment: 1 },
      },
    });
    return;
  }
  await tx.attendanceDay.delete({ where: { id: day.id } });
}

type CancelLeaveProjectionInput = {
  request: LeaveRequestWithType;
  actor: ActorContext;
  companyId: string | null;
  reason: string | null;
  payload?: unknown;
  now?: Date;
};

/**
 * Projects a leave cancellation onto the request, balances, attendance days,
 * outbox and audit. Pre-approval cancels release pending; approved cancels
 * restore used days, reverse LEAVE day projections and enqueue leave.cancelled.
 */
export async function projectLeaveCancellation(
  tx: Prisma.TransactionClient,
  input: CancelLeaveProjectionInput,
): Promise<LeaveRequestWithType> {
  await lockLeaveRequest(tx, input.request.id);
  const fresh = await tx.leaveRequest.findUnique({
    where: { id: input.request.id },
    include: { leaveType: true },
  });
  if (!fresh) throw domainError("NOT_FOUND");
  const request = fresh;
  if (request.status === "CANCELLED" || request.status === "REJECTED") {
    return request;
  }
  const now = input.now ?? new Date();
  const payload = parsePayload(input.payload);
  const companyId = await resolveRequestCompanyId(tx, request, input.companyId);
  const allocations = await resolveAllocations(tx, request, payload, companyId);
  const reason = input.reason?.trim() || "leave_request_cancelled";
  const wasApproved =
    request.status === "APPROVED" || request.status === "COMPLETED";
  const previousStatus = request.status;
  const updated = await tx.leaveRequest.update({
    where: { id: request.id },
    data: { status: "CANCELLED", cancelledAt: now },
    include: { leaveType: true },
  });
  if (wasApproved) {
    await releaseUsedAllocations(tx, request, allocations, reason);
    const dateStrings = await resolveLeaveDateStrings(
      tx,
      request,
      payload,
      companyId,
    );
    for (const dateText of dateStrings) {
      await reverseDayProjection(tx, { request, dateText, companyId });
    }
    await enqueueEvent(tx, {
      tenantId: request.tenantId,
      eventType: "leave.cancelled",
      aggregateType: "LeaveRequest",
      aggregateId: request.id,
      payload: {
        leaveRequestId: request.id,
        employeeId: request.employeeId,
        leaveTypeId: request.leaveTypeId,
        daysRequested: toLeaveNumber(request.daysRequested),
        startDate: formatCalendarDate(request.startDate),
        endDate: formatCalendarDate(request.endDate),
        payrollImpact: request.leaveType.payrollImpact,
        paid: request.leaveType.paid,
        allocations,
      },
    });
  } else {
    await releasePendingAllocations(tx, request, allocations, reason);
  }
  await writeAudit(tx, {
    ctx: input.actor,
    tenantId: request.tenantId,
    companyId,
    action: "LEAVE_CANCELLED",
    entityType: "LeaveRequest",
    entityId: request.id,
    before: { status: previousStatus },
    after: {
      status: "CANCELLED",
      compensating: wasApproved,
      employeeId: request.employeeId,
      leaveTypeId: request.leaveTypeId,
      startDate: formatCalendarDate(request.startDate),
      endDate: formatCalendarDate(request.endDate),
    },
    reason,
  });
  return updated;
}

/**
 * Workflow completion handler for LEAVE_REQUEST. In one transaction it marks
 * the request APPROVED, consumes reserved balance into used, projects LEAVE
 * attendance days, enqueues leave.approved, audits and notifies the requester.
 */
export async function applyLeaveApproval(
  tx: Prisma.TransactionClient,
  context: CompletionHandlerContext,
): Promise<void> {
  if (context.instance.entityType !== "LeaveRequest") return;
  await lockLeaveRequest(tx, context.instance.entityId);
  const request = await tx.leaveRequest.findUnique({
    where: { id: context.instance.entityId },
    include: { leaveType: true },
  });
  if (!request) throw domainError("NOT_FOUND");
  if (request.tenantId !== context.tenantId) {
    throw domainError("TENANT_SCOPE_VIOLATION");
  }
  if (request.requestedBy !== context.instance.requestedBy) {
    throw domainError("CONFLICT_STATE", {
      requestedBy: "workflow_owner_mismatch",
    });
  }
  if (request.status === "APPROVED" || request.status === "COMPLETED") {
    return;
  }
  if (request.status !== "SUBMITTED" && request.status !== "IN_REVIEW") {
    throw domainError("CONFLICT_STATE", { status: "not_approvable" });
  }
  const payload = parsePayload(context.payload);
  const companyId = await resolveRequestCompanyId(
    tx,
    request,
    context.companyId,
  );
  const allocations = await resolveAllocations(tx, request, payload, companyId);
  for (const allocation of allocations) {
    const balance = await findBalance(tx, request, allocation.periodYear);
    if (!balance) {
      throw domainError("CONFLICT_STATE", { balance: "missing" });
    }
    await consumeLeaveBalance(tx, {
      balanceId: balance.id,
      days: allocation.days,
      reason: "leave_request_approved",
      referenceType: "LEAVE_REQUEST",
      referenceId: request.id,
    });
  }
  const timezone = await resolveRequestTimezone(tx, request);
  const dateStrings = await resolveLeaveDateStrings(
    tx,
    request,
    payload,
    companyId,
  );
  for (const dateText of dateStrings) {
    const workDate = parseCalendarDate(dateText);
    if (!workDate) continue;
    await lockAttendanceDay(
      tx,
      request.tenantId,
      request.employeeId,
      dateOnlyStringFromUtcDate(workDate),
    );
    await tx.attendanceDay.upsert({
      where: {
        employeeId_workDate: {
          employeeId: request.employeeId,
          workDate,
        },
      },
      create: {
        tenantId: request.tenantId,
        employeeId: request.employeeId,
        workDate,
        timezone,
        dayStatus: "LEAVE",
        computedAt: context.completedAt,
      },
      update: {
        dayStatus: "LEAVE",
        timezone,
        computedAt: context.completedAt,
        version: { increment: 1 },
      },
    });
  }
  const previousStatus = request.status;
  await tx.leaveRequest.update({
    where: { id: request.id },
    data: { status: "APPROVED", decidedAt: context.completedAt },
  });
  await enqueueEvent(tx, {
    tenantId: request.tenantId,
    eventType: "leave.approved",
    aggregateType: "LeaveRequest",
    aggregateId: request.id,
    payload: {
      leaveRequestId: request.id,
      employeeId: request.employeeId,
      leaveTypeId: request.leaveTypeId,
      daysRequested: toLeaveNumber(request.daysRequested),
      startDate: formatCalendarDate(request.startDate),
      endDate: formatCalendarDate(request.endDate),
      payrollImpact: request.leaveType.payrollImpact,
      paid: request.leaveType.paid,
      allocations,
    },
  });
  await writeAudit(tx, {
    ctx: context.actor,
    tenantId: request.tenantId,
    companyId,
    action: "LEAVE_APPROVED",
    entityType: "LeaveRequest",
    entityId: request.id,
    before: { status: previousStatus },
    after: {
      status: "APPROVED",
      employeeId: request.employeeId,
      leaveTypeId: request.leaveTypeId,
      startDate: formatCalendarDate(request.startDate),
      endDate: formatCalendarDate(request.endDate),
      daysRequested: toLeaveNumber(request.daysRequested),
      allocations,
    },
  });
  await notify(
    {
      tenantId: request.tenantId,
      userIds: [request.requestedBy],
      templateCode: "leave.approved",
      variables: {
        leave_request_id: request.id,
        employee_id: request.employeeId,
        start_date: formatCalendarDate(request.startDate),
        end_date: formatCalendarDate(request.endDate),
      },
    },
    tx,
  );
}

type SyncLeaveRequestWorkflowOutcomeInput = {
  instance: WorkflowInstance;
  actor: ActorContext;
  outcome: "REJECTED" | "CANCELLED" | "RETURNED" | "RESUBMITTED";
  reason?: string | null;
};

/**
 * Projects workflow REJECT/RETURN/CANCEL outcomes onto the linked
 * LeaveRequest so no request remains stuck pending after the workflow closes.
 */
export async function syncLeaveRequestWorkflowOutcome(
  tx: Prisma.TransactionClient,
  input: SyncLeaveRequestWorkflowOutcomeInput,
): Promise<void> {
  const instance = input.instance;
  if (instance.type !== "LEAVE_REQUEST") return;
  if (instance.entityType !== "LeaveRequest") return;
  const request = await tx.leaveRequest.findUnique({
    where: { id: instance.entityId },
    include: { leaveType: true },
  });
  if (!request || request.tenantId !== instance.tenantId) return;
  const now = new Date();
  const payload = parsePayload(instance.payload);
  if (input.outcome === "CANCELLED") {
    await projectLeaveCancellation(tx, {
      request,
      actor: input.actor,
      companyId: instance.companyId,
      reason: input.reason ?? null,
      payload: instance.payload,
      now,
    });
    return;
  }
  if (input.outcome === "RESUBMITTED") {
    if (request.status !== "RETURNED") return;
    await tx.leaveRequest.update({
      where: { id: request.id },
      data: { status: "SUBMITTED" },
    });
    await writeAudit(tx, {
      ctx: input.actor,
      tenantId: request.tenantId,
      companyId: instance.companyId,
      action: "LEAVE_RESUBMITTED",
      entityType: "LeaveRequest",
      entityId: request.id,
      before: { status: "RETURNED" },
      after: {
        status: "SUBMITTED",
        employeeId: request.employeeId,
        leaveTypeId: request.leaveTypeId,
      },
    });
    return;
  }
  if (request.status !== "SUBMITTED" && request.status !== "IN_REVIEW") {
    return;
  }
  if (input.outcome === "REJECTED") {
    const companyId = await resolveRequestCompanyId(
      tx,
      request,
      instance.companyId,
    );
    const allocations = await resolveAllocations(
      tx,
      request,
      payload,
      companyId,
    );
    const reason = input.reason?.trim() || "leave_request_rejected";
    await releasePendingAllocations(tx, request, allocations, reason);
    await tx.leaveRequest.update({
      where: { id: request.id },
      data: { status: "REJECTED", decidedAt: now },
    });
    await writeAudit(tx, {
      ctx: input.actor,
      tenantId: request.tenantId,
      companyId: instance.companyId,
      action: "LEAVE_REJECTED",
      entityType: "LeaveRequest",
      entityId: request.id,
      before: { status: request.status },
      after: {
        status: "REJECTED",
        employeeId: request.employeeId,
        leaveTypeId: request.leaveTypeId,
      },
      reason,
    });
    await notify(
      {
        tenantId: request.tenantId,
        userIds: [request.requestedBy],
        templateCode: "leave.rejected",
        variables: {
          leave_request_id: request.id,
          employee_id: request.employeeId,
          start_date: formatCalendarDate(request.startDate),
          end_date: formatCalendarDate(request.endDate),
        },
      },
      tx,
    );
    return;
  }
  const reason = input.reason?.trim() || "leave_request_returned";
  await tx.leaveRequest.update({
    where: { id: request.id },
    data: { status: "RETURNED" },
  });
  await writeAudit(tx, {
    ctx: input.actor,
    tenantId: request.tenantId,
    companyId: instance.companyId,
    action: "LEAVE_RETURNED",
    entityType: "LeaveRequest",
    entityId: request.id,
    before: { status: request.status },
    after: {
      status: "RETURNED",
      employeeId: request.employeeId,
      leaveTypeId: request.leaveTypeId,
    },
    reason,
  });
}
