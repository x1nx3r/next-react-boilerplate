import type {
  Employee,
  Employment,
  EmploymentEvent,
  Prisma,
  WorkflowInstance,
} from "@/generated/prisma/client";
import { writeAudit } from "@/lib/audit/write";
import type { ActorContext } from "@/lib/identity/actor-core";
import { getConfig } from "@/lib/platform/config";
import { domainError } from "@/lib/platform/errors";
import { toJsonValue } from "@/lib/platform/json";
import { enqueueEvent } from "@/lib/platform/outbox";
import type { CompletionHandlerContext } from "@/lib/workflow/completion";
import {
  EMPLOYMENT_STATUS_VALUES,
  assertEmploymentTransition,
  isEffectiveDateDue,
  resolveResignationStatus,
  utcDateOnly,
  type EmploymentStatusValue,
} from "@/lib/people/employment-event-policy";
import { employeeModuleError } from "@/lib/people/employee-errors";
import {
  DEFAULT_TASK_REQUIREMENT,
  loadTaskRequirements,
} from "@/lib/onboarding/requirements";
import { effectiveRangesOverlap } from "@/lib/people/assignments";
import { nextEmployeeCode } from "@/lib/people/numbering";
import {
  addUtcDays,
  formatDateOnly,
  parseDateOnly,
  peopleError,
} from "@/lib/people/org-schemas";

export type EmploymentEventRequest = Record<string, unknown>;

export type ValidateEmploymentEventInput = {
  eventType: string;
  employeeId: string;
  employment: Employment;
  request: EmploymentEventRequest;
  checkOnboardingGate?: boolean;
};

type ApplyEmploymentEventArgs = {
  event: EmploymentEvent;
  actor: ActorContext;
  appliedAt?: Date;
};

const CONTRACT_DATE_FIELDS = [
  "contractEndDate",
  "endDate",
  "probationEndDate",
] as const;

function hasOwn(record: Record<string, unknown>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(record, key);
}

function readEventRequest(event: EmploymentEvent): EmploymentEventRequest {
  const snapshot = event.afterSnapshot;
  if (!snapshot || typeof snapshot !== "object" || Array.isArray(snapshot)) {
    return {};
  }
  const record = snapshot as Record<string, unknown>;
  const request = record.request;
  if (request && typeof request === "object" && !Array.isArray(request)) {
    return request as EmploymentEventRequest;
  }
  return record;
}

function requireString(record: EmploymentEventRequest, key: string): string {
  const value = record[key];
  if (typeof value !== "string" || value.trim().length === 0) {
    throw domainError("VALIDATION_FAILED", { [key]: "validation.required" });
  }
  return value.trim();
}

function parseStatusValue(
  value: unknown,
  field: string,
): EmploymentStatusValue {
  if (
    typeof value !== "string" ||
    !(EMPLOYMENT_STATUS_VALUES as readonly string[]).includes(value)
  ) {
    throw domainError("VALIDATION_FAILED", {
      [field]: "validation.invalidStatus",
    });
  }
  return value as EmploymentStatusValue;
}

function parseNullableDate(value: unknown, field: string): Date | null {
  if (value === null) return null;
  return parseDateOnly(value, field);
}

async function loadActiveOrgUnit(
  tx: Prisma.TransactionClient,
  tenantId: string,
  companyId: string,
  orgUnitId: string,
) {
  const orgUnit = await tx.organizationUnit.findFirst({
    where: { id: orgUnitId, tenantId },
  });
  if (
    !orgUnit ||
    orgUnit.status !== "ACTIVE" ||
    orgUnit.companyId !== companyId
  ) {
    throw domainError("VALIDATION_FAILED", {
      orgUnitId: "invalid_or_inactive",
    });
  }
  return orgUnit;
}

async function loadActivePosition(
  tx: Prisma.TransactionClient,
  tenantId: string,
  companyId: string,
  positionId: string,
) {
  const position = await tx.position.findFirst({
    where: { id: positionId, tenantId },
  });
  if (
    !position ||
    position.status !== "ACTIVE" ||
    (position.companyId !== null && position.companyId !== companyId)
  ) {
    throw domainError("VALIDATION_FAILED", {
      positionId: "invalid_or_inactive",
    });
  }
  return position;
}

async function assertManagerEligible(
  tx: Prisma.TransactionClient,
  tenantId: string,
  employeeId: string,
  managerEmployeeId: string,
): Promise<void> {
  if (managerEmployeeId === employeeId) {
    throw peopleError("SELF_MANAGER_INVALID", 422, {
      managerEmployeeId: "self_manager_invalid",
    });
  }
  const manager = await tx.employee.findFirst({
    where: { id: managerEmployeeId, tenantId },
    select: { id: true, employment: { select: { status: true } } },
  });
  if (
    !manager ||
    !manager.employment ||
    manager.employment.status === "TERMINATED" ||
    manager.employment.status === "ARCHIVED"
  ) {
    throw peopleError("MANAGER_INACTIVE", 409, {
      managerEmployeeId: "manager_inactive",
    });
  }
}

async function assertOnboardingGate(
  tx: Prisma.TransactionClient,
  input: {
    employment: Employment;
    employeeId: string;
    targetStatus: EmploymentStatusValue;
  },
): Promise<void> {
  if (
    input.employment.status !== "PREBOARDING" ||
    (input.targetStatus !== "PROBATION" && input.targetStatus !== "ACTIVE")
  ) {
    return;
  }
  const gate = await getConfig<unknown>(
    input.employment.tenantId,
    input.employment.companyId,
    "EMPLOYMENT",
    "onboarding_gate_activation",
    tx,
  );
  if (gate !== true) return;
  const openTasks = await tx.onboardingTask.findMany({
    where: {
      tenantId: input.employment.tenantId,
      employeeId: input.employeeId,
      status: { notIn: ["COMPLETED", "WAIVED"] },
    },
    select: { taskCode: true },
  });
  if (openTasks.length === 0) return;
  const requirements = await loadTaskRequirements(tx, {
    tenantId: input.employment.tenantId,
    employeeId: input.employeeId,
    taskCodes: openTasks.map((task) => task.taskCode),
  });
  const blocking = openTasks
    .map((task) => task.taskCode)
    .filter(
      (code) => (requirements.get(code) ?? DEFAULT_TASK_REQUIREMENT).required,
    )
    .sort();
  if (blocking.length > 0) {
    throw employeeModuleError(
      "ONBOARDING_INCOMPLETE",
      409,
      { onboarding: "incomplete", openTasks: blocking.join(",") },
      "Required onboarding tasks are still open.",
    );
  }
}

async function resolveCompanyChangeTarget(
  tx: Prisma.TransactionClient,
  employment: Employment,
  request: EmploymentEventRequest,
) {
  const companyId = requireString(request, "companyId");
  const orgUnitId = requireString(request, "orgUnitId");
  const positionId = requireString(request, "positionId");
  const company = await tx.company.findFirst({
    where: { id: companyId },
    select: { id: true, tenantId: true, status: true },
  });
  if (!company || company.status !== "ACTIVE") {
    throw domainError("VALIDATION_FAILED", {
      companyId: "invalid_or_inactive",
    });
  }
  const orgUnit = await loadActiveOrgUnit(
    tx,
    company.tenantId,
    company.id,
    orgUnitId,
  );
  const position = await loadActivePosition(
    tx,
    company.tenantId,
    company.id,
    positionId,
  );
  const requestedType =
    typeof request.employmentTypeId === "string" &&
    request.employmentTypeId.trim().length > 0
      ? request.employmentTypeId.trim()
      : null;
  const employmentTypeId =
    requestedType ??
    (company.tenantId === employment.tenantId
      ? employment.employmentTypeId
      : null);
  if (!employmentTypeId) {
    throw domainError("VALIDATION_FAILED", {
      employmentTypeId: "validation.required",
    });
  }
  const employmentType = await tx.masterValue.findFirst({
    where: {
      id: employmentTypeId,
      tenantId: company.tenantId,
      type: "EMPLOYMENT_TYPE",
    },
  });
  if (!employmentType || !employmentType.active) {
    throw domainError("VALIDATION_FAILED", {
      employmentTypeId: "invalid_or_inactive",
    });
  }
  return { company, orgUnit, position, employmentType };
}

export async function validateEmploymentEventRequest(
  tx: Prisma.TransactionClient,
  input: ValidateEmploymentEventInput,
): Promise<void> {
  const { eventType, request, employment } = input;
  switch (eventType) {
    case "PROMOTION": {
      await loadActivePosition(
        tx,
        employment.tenantId,
        employment.companyId,
        requireString(request, "positionId"),
      );
      return;
    }
    case "TRANSFER": {
      await loadActiveOrgUnit(
        tx,
        employment.tenantId,
        employment.companyId,
        requireString(request, "orgUnitId"),
      );
      return;
    }
    case "MANAGER_CHANGE": {
      await assertManagerEligible(
        tx,
        employment.tenantId,
        input.employeeId,
        requireString(request, "managerEmployeeId"),
      );
      return;
    }
    case "CONTRACT_CHANGE": {
      if (
        !CONTRACT_DATE_FIELDS.some((field) => hasOwn(request, field)) &&
        !hasOwn(request, "contractMetadata")
      ) {
        throw domainError("VALIDATION_FAILED", {
          contractEndDate: "validation.required",
        });
      }
      for (const field of CONTRACT_DATE_FIELDS) {
        if (hasOwn(request, field)) {
          parseNullableDate(request[field], field);
        }
      }
      return;
    }
    case "COMPANY_CHANGE": {
      await resolveCompanyChangeTarget(tx, employment, request);
      return;
    }
    case "STATUS_CHANGE": {
      const targetStatus = parseStatusValue(request.status, "status");
      assertEmploymentTransition(employment.status, targetStatus);
      if (input.checkOnboardingGate) {
        await assertOnboardingGate(tx, {
          employment,
          employeeId: input.employeeId,
          targetStatus,
        });
      }
      return;
    }
    case "RESIGNATION": {
      const targetStatus = resolveResignationStatus(
        typeof request.status === "string" ? request.status : undefined,
      );
      assertEmploymentTransition(employment.status, targetStatus);
      return;
    }
    case "PROBATION_CONFIRM": {
      if (employment.status !== "PROBATION") {
        throw employeeModuleError(
          "CONFLICT_STATE",
          409,
          { status: "invalid_transition" },
          "State transition is not allowed.",
        );
      }
      assertEmploymentTransition(employment.status, "ACTIVE");
      return;
    }
    default: {
      throw domainError("VALIDATION_FAILED", {
        eventType: "validation.invalidValue",
      });
    }
  }
}

function buildBeforeSnapshot(
  employee: Employee,
  employment: Employment,
): Record<string, unknown> {
  return {
    employeeId: employee.id,
    personId: employee.personId,
    employeeCode: employee.employeeCode,
    employeeStatus: employee.status,
    employeeStatusEffectiveAt: formatDateOnly(employee.statusEffectiveAt),
    employmentId: employment.id,
    companyId: employment.companyId,
    orgUnitId: employment.orgUnitId,
    positionId: employment.positionId,
    employmentTypeId: employment.employmentTypeId,
    startDate: formatDateOnly(employment.startDate),
    endDate: employment.endDate ? formatDateOnly(employment.endDate) : null,
    contractEndDate: employment.contractEndDate
      ? formatDateOnly(employment.contractEndDate)
      : null,
    probationEndDate: employment.probationEndDate
      ? formatDateOnly(employment.probationEndDate)
      : null,
    status: employment.status,
    statusEffectiveAt: formatDateOnly(employment.statusEffectiveAt),
  };
}

async function cancelPendingContractAlerts(
  tx: Prisma.TransactionClient,
  input: { tenantId: string; employeeId: string; employmentId: string },
): Promise<number> {
  const pending = await tx.notificationMessage.findMany({
    where: {
      tenantId: input.tenantId,
      templateCode: "contract.expiry.upcoming",
      status: { in: ["QUEUED", "FAILED", "SKIPPED"] },
    },
    select: { id: true, payload: true },
  });
  const ids = pending
    .filter((row) => {
      const payload = row.payload;
      if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
        return false;
      }
      const record = payload as Record<string, unknown>;
      return (
        record.employeeId === input.employeeId ||
        record.employmentId === input.employmentId
      );
    })
    .map((row) => row.id);
  if (ids.length === 0) return 0;
  const result = await tx.notificationMessage.deleteMany({
    where: { id: { in: ids }, tenantId: input.tenantId },
  });
  return result.count;
}

async function applyManagerChange(
  tx: Prisma.TransactionClient,
  input: {
    event: EmploymentEvent;
    employee: Employee;
    employment: Employment;
    request: EmploymentEventRequest;
    actor: ActorContext;
  },
): Promise<Record<string, unknown>> {
  const { event, employee, employment, request, actor } = input;
  const managerEmployeeId = requireString(request, "managerEmployeeId");
  await assertManagerEligible(
    tx,
    employment.tenantId,
    employee.id,
    managerEmployeeId,
  );
  const effectiveDate = utcDateOnly(event.effectiveDate);
  const closedDate = addUtcDays(effectiveDate, -1);
  const current = await tx.reportingAssignment.findFirst({
    where: {
      tenantId: employment.tenantId,
      employeeId: employee.id,
      type: "PRIMARY",
      effectiveFrom: { lte: effectiveDate },
      OR: [{ effectiveTo: null }, { effectiveTo: { gte: effectiveDate } }],
    },
    orderBy: [{ effectiveFrom: "desc" }],
  });
  if (current && current.effectiveFrom.getTime() > closedDate.getTime()) {
    throw domainError("VALIDATION_FAILED", {
      effectiveDate: "must_be_after_current_effective_from",
    });
  }
  const existing = await tx.reportingAssignment.findMany({
    where: {
      tenantId: employment.tenantId,
      employeeId: employee.id,
      type: "PRIMARY",
    },
    select: { id: true, effectiveFrom: true, effectiveTo: true },
  });
  const conflict = existing.some((row) => {
    const range =
      current && row.id === current.id
        ? { start: row.effectiveFrom, end: closedDate }
        : { start: row.effectiveFrom, end: row.effectiveTo };
    return effectiveRangesOverlap({ start: effectiveDate, end: null }, range);
  });
  if (conflict) {
    throw peopleError("ASSIGNMENT_CONFLICT", 409, {
      employeeId: "primary_overlap",
    });
  }
  let closedId: string | null = null;
  if (current) {
    await tx.reportingAssignment.update({
      where: { id: current.id },
      data: { effectiveTo: closedDate },
    });
    closedId = current.id;
  }
  const created = await tx.reportingAssignment.create({
    data: {
      tenantId: employment.tenantId,
      employeeId: employee.id,
      managerEmployeeId,
      type: "PRIMARY",
      effectiveFrom: effectiveDate,
      effectiveTo: null,
      note:
        typeof request.note === "string" && request.note.trim().length > 0
          ? request.note.trim()
          : event.reason,
    },
  });
  await enqueueEvent(tx, {
    tenantId: employment.tenantId,
    eventType: "employment.assignment.changed",
    aggregateType: "Employee",
    aggregateId: employee.id,
    payload: {
      employmentEventId: event.id,
      employeeId: employee.id,
      managerEmployeeId,
      assignmentId: created.id,
      previousAssignmentId: closedId,
      effectiveDate: formatDateOnly(effectiveDate),
    },
    correlationId: actor.requestId,
  });
  return {
    managerEmployeeId,
    closedAssignmentId: closedId,
    closedEffectiveTo: current ? formatDateOnly(closedDate) : null,
    assignmentId: created.id,
    effectiveFrom: formatDateOnly(created.effectiveFrom),
  };
}

async function applyCompanyChange(
  tx: Prisma.TransactionClient,
  input: {
    event: EmploymentEvent;
    employee: Employee;
    employment: Employment;
    request: EmploymentEventRequest;
    actor: ActorContext;
    appliedAt: Date;
  },
): Promise<Record<string, unknown>> {
  const { event, employee, employment, request, actor, appliedAt } = input;
  const target = await resolveCompanyChangeTarget(tx, employment, request);
  const effectiveDate = utcDateOnly(event.effectiveDate);
  const closedDate = addUtcDays(effectiveDate, -1);
  const targetTenantId = target.company.tenantId;
  await tx.employment.update({
    where: { id: employment.id },
    data: {
      status: "TERMINATED",
      statusEffectiveAt: closedDate,
      endDate: closedDate,
      version: { increment: 1 },
    },
  });
  await tx.employee.update({
    where: { id: employee.id },
    data: { status: "TERMINATED", statusEffectiveAt: closedDate },
  });
  const employeeCode = await nextEmployeeCode(tx, targetTenantId);
  const newEmployee = await tx.employee.create({
    data: {
      tenantId: targetTenantId,
      personId: employee.personId,
      employeeCode,
      companyId: target.company.id,
      status: "PREBOARDING",
      statusEffectiveAt: effectiveDate,
    },
  });
  const newEmployment = await tx.employment.create({
    data: {
      tenantId: targetTenantId,
      employeeId: newEmployee.id,
      companyId: target.company.id,
      orgUnitId: target.orgUnit.id,
      positionId: target.position.id,
      employmentTypeId: target.employmentType.id,
      startDate: effectiveDate,
      status: "PREBOARDING",
      statusEffectiveAt: effectiveDate,
    },
  });
  await tx.employmentEvent.create({
    data: {
      tenantId: targetTenantId,
      employeeId: newEmployee.id,
      eventType: "JOIN",
      effectiveDate,
      reason: "JOIN",
      afterSnapshot: toJsonValue({
        employeeId: newEmployee.id,
        personId: employee.personId,
        employmentId: newEmployment.id,
        employeeCode,
        companyId: target.company.id,
        orgUnitId: target.orgUnit.id,
        positionId: target.position.id,
        startDate: formatDateOnly(effectiveDate),
      }),
      status: "APPLIED",
      createdBy: actor.userId,
      appliedAt,
    },
  });
  await writeAudit(tx, {
    ctx: actor,
    tenantId: targetTenantId,
    companyId: target.company.id,
    action: "EMPLOYEE_CREATED",
    entityType: "Employee",
    entityId: newEmployee.id,
    after: {
      employeeId: newEmployee.id,
      personId: employee.personId,
      employmentId: newEmployment.id,
      employeeCode,
      companyId: target.company.id,
      orgUnitId: target.orgUnit.id,
      positionId: target.position.id,
      employmentTypeId: target.employmentType.id,
      startDate: formatDateOnly(effectiveDate),
      status: "PREBOARDING",
      sourceEmploymentEventId: event.id,
    },
  });
  await enqueueEvent(tx, {
    tenantId: employment.tenantId,
    eventType: "employment.status.changed",
    aggregateType: "Employee",
    aggregateId: employee.id,
    payload: {
      employmentEventId: event.id,
      employeeId: employee.id,
      previousStatus: employment.status,
      status: "TERMINATED",
      effectiveDate: formatDateOnly(effectiveDate),
      replacementEmployeeId: newEmployee.id,
    },
    correlationId: actor.requestId,
  });
  await enqueueEvent(tx, {
    tenantId: targetTenantId,
    eventType: "employment.started",
    aggregateType: "Employee",
    aggregateId: newEmployee.id,
    payload: {
      employmentEventId: event.id,
      employeeId: newEmployee.id,
      personId: employee.personId,
      employmentId: newEmployment.id,
      employeeCode,
      companyId: target.company.id,
      startDate: formatDateOnly(effectiveDate),
    },
    correlationId: actor.requestId,
  });
  return {
    newEmployeeId: newEmployee.id,
    newEmploymentId: newEmployment.id,
    newEmployeeCode: employeeCode,
    targetTenantId,
    targetCompanyId: target.company.id,
    closedEmployeeStatus: "TERMINATED",
    closedAt: formatDateOnly(closedDate),
  };
}

async function applyStatusTransition(
  tx: Prisma.TransactionClient,
  input: {
    event: EmploymentEvent;
    employee: Employee;
    employment: Employment;
    request: EmploymentEventRequest;
    actor: ActorContext;
  },
  targetStatus: EmploymentStatusValue,
): Promise<Record<string, unknown>> {
  const { event, employee, employment, actor } = input;
  const effectiveDate = utcDateOnly(event.effectiveDate);
  assertEmploymentTransition(employment.status, targetStatus);
  await assertOnboardingGate(tx, {
    employment,
    employeeId: employee.id,
    targetStatus,
  });
  await tx.employment.update({
    where: { id: employment.id },
    data: {
      status: targetStatus,
      statusEffectiveAt: effectiveDate,
      version: { increment: 1 },
    },
  });
  await tx.employee.update({
    where: { id: employee.id },
    data: { status: targetStatus, statusEffectiveAt: effectiveDate },
  });
  await enqueueEvent(tx, {
    tenantId: employment.tenantId,
    eventType: "employment.status.changed",
    aggregateType: "Employee",
    aggregateId: employee.id,
    payload: {
      employmentEventId: event.id,
      employeeId: employee.id,
      previousStatus: employment.status,
      status: targetStatus,
      effectiveDate: formatDateOnly(effectiveDate),
    },
    correlationId: actor.requestId,
  });
  if (targetStatus === "TERMINATED") {
    await enqueueEvent(tx, {
      tenantId: employment.tenantId,
      eventType: "employee.terminated",
      aggregateType: "Employee",
      aggregateId: employee.id,
      payload: {
        employmentEventId: event.id,
        employeeId: employee.id,
        effectiveDate: formatDateOnly(effectiveDate),
        reason: event.reason,
      },
      correlationId: actor.requestId,
    });
  }
  return {
    previousStatus: employment.status,
    status: targetStatus,
    statusEffectiveAt: formatDateOnly(effectiveDate),
  };
}

/**
 * Applies an employment event to the Employment/Employee projections and
 * performs per-type side effects. Idempotent for APPLIED events.
 */
export async function applyEmploymentEvent(
  tx: Prisma.TransactionClient,
  args: ApplyEmploymentEventArgs,
): Promise<EmploymentEvent> {
  const { event, actor } = args;
  if (event.status === "APPLIED") return event;
  if (event.status !== "PENDING_APPROVAL" && event.status !== "SCHEDULED") {
    throw employeeModuleError(
      "CONFLICT_STATE",
      409,
      { status: "not_applicable" },
      "Employment event cannot be applied in its current state.",
    );
  }
  const appliedAt = args.appliedAt ?? new Date();
  const employee = await tx.employee.findFirst({
    where: { id: event.employeeId, tenantId: event.tenantId },
    include: { employment: true },
  });
  if (!employee || !employee.employment) {
    throw domainError("NOT_FOUND");
  }
  const employment = employee.employment;
  const request = readEventRequest(event);
  await validateEmploymentEventRequest(tx, {
    eventType: event.eventType,
    employeeId: employee.id,
    employment,
    request,
    checkOnboardingGate: true,
  });
  const before = buildBeforeSnapshot(employee, employment);
  const effectiveDate = utcDateOnly(event.effectiveDate);
  let applied: Record<string, unknown>;
  switch (event.eventType) {
    case "PROMOTION": {
      const positionId = requireString(request, "positionId");
      const position = await loadActivePosition(
        tx,
        employment.tenantId,
        employment.companyId,
        positionId,
      );
      await tx.employment.update({
        where: { id: employment.id },
        data: { positionId: position.id, version: { increment: 1 } },
      });
      await enqueueEvent(tx, {
        tenantId: employment.tenantId,
        eventType: "employment.assignment.changed",
        aggregateType: "Employee",
        aggregateId: employee.id,
        payload: {
          employmentEventId: event.id,
          employeeId: employee.id,
          positionId: position.id,
          previousPositionId: employment.positionId,
          levelId: position.levelId,
          gradeId: position.gradeId,
          effectiveDate: formatDateOnly(effectiveDate),
        },
        correlationId: actor.requestId,
      });
      applied = {
        positionId: position.id,
        previousPositionId: employment.positionId,
        levelId: position.levelId,
        gradeId: position.gradeId,
        positionTitle: position.title,
      };
      break;
    }
    case "TRANSFER": {
      const orgUnitId = requireString(request, "orgUnitId");
      const orgUnit = await loadActiveOrgUnit(
        tx,
        employment.tenantId,
        employment.companyId,
        orgUnitId,
      );
      await tx.employment.update({
        where: { id: employment.id },
        data: { orgUnitId: orgUnit.id, version: { increment: 1 } },
      });
      await enqueueEvent(tx, {
        tenantId: employment.tenantId,
        eventType: "employment.assignment.changed",
        aggregateType: "Employee",
        aggregateId: employee.id,
        payload: {
          employmentEventId: event.id,
          employeeId: employee.id,
          orgUnitId: orgUnit.id,
          previousOrgUnitId: employment.orgUnitId,
          effectiveDate: formatDateOnly(effectiveDate),
        },
        correlationId: actor.requestId,
      });
      applied = {
        orgUnitId: orgUnit.id,
        previousOrgUnitId: employment.orgUnitId,
      };
      break;
    }
    case "MANAGER_CHANGE": {
      applied = await applyManagerChange(tx, {
        event,
        employee,
        employment,
        request,
        actor,
      });
      break;
    }
    case "CONTRACT_CHANGE": {
      const updateData: Prisma.EmploymentUpdateInput = {
        version: { increment: 1 },
      };
      const appliedFields: Record<string, unknown> = {};
      for (const field of CONTRACT_DATE_FIELDS) {
        if (!hasOwn(request, field)) continue;
        const parsed = parseNullableDate(request[field], field);
        if (field === "contractEndDate") {
          updateData.contractEndDate = parsed;
        } else if (field === "endDate") {
          updateData.endDate = parsed;
        } else if (field === "probationEndDate") {
          updateData.probationEndDate = parsed;
        }
        appliedFields[field] = parsed ? formatDateOnly(parsed) : null;
      }
      await tx.employment.update({
        where: { id: employment.id },
        data: updateData,
      });
      if (hasOwn(request, "contractMetadata")) {
        appliedFields.contractMetadata = request.contractMetadata ?? null;
      }
      const cancelledAlerts = await cancelPendingContractAlerts(tx, {
        tenantId: employment.tenantId,
        employeeId: employee.id,
        employmentId: employment.id,
      });
      applied = { ...appliedFields, cancelledAlerts };
      break;
    }
    case "COMPANY_CHANGE": {
      applied = await applyCompanyChange(tx, {
        event,
        employee,
        employment,
        request,
        actor,
        appliedAt,
      });
      break;
    }
    case "STATUS_CHANGE": {
      const targetStatus = parseStatusValue(request.status, "status");
      applied = await applyStatusTransition(
        tx,
        { event, employee, employment, request, actor },
        targetStatus,
      );
      break;
    }
    case "RESIGNATION": {
      const targetStatus = resolveResignationStatus(
        typeof request.status === "string" ? request.status : undefined,
      );
      applied = await applyStatusTransition(
        tx,
        { event, employee, employment, request, actor },
        targetStatus,
      );
      break;
    }
    case "PROBATION_CONFIRM": {
      if (employment.status !== "PROBATION") {
        throw employeeModuleError(
          "CONFLICT_STATE",
          409,
          { status: "invalid_transition" },
          "State transition is not allowed.",
        );
      }
      assertEmploymentTransition(employment.status, "ACTIVE");
      await tx.employment.update({
        where: { id: employment.id },
        data: {
          status: "ACTIVE",
          statusEffectiveAt: effectiveDate,
          version: { increment: 1 },
        },
      });
      await tx.employee.update({
        where: { id: employee.id },
        data: { status: "ACTIVE", statusEffectiveAt: effectiveDate },
      });
      await enqueueEvent(tx, {
        tenantId: employment.tenantId,
        eventType: "employment.status.changed",
        aggregateType: "Employee",
        aggregateId: employee.id,
        payload: {
          employmentEventId: event.id,
          employeeId: employee.id,
          previousStatus: employment.status,
          status: "ACTIVE",
          effectiveDate: formatDateOnly(effectiveDate),
        },
        correlationId: actor.requestId,
      });
      applied = {
        previousStatus: employment.status,
        status: "ACTIVE",
        statusEffectiveAt: formatDateOnly(effectiveDate),
      };
      break;
    }
    default: {
      throw domainError("VALIDATION_FAILED", {
        eventType: "validation.invalidValue",
      });
    }
  }
  const updated = await tx.employmentEvent.update({
    where: { id: event.id },
    data: {
      status: "APPLIED",
      appliedAt,
      beforeSnapshot: toJsonValue(before),
      afterSnapshot: toJsonValue({ request, applied }),
    },
  });
  await writeAudit(tx, {
    ctx: actor,
    tenantId: event.tenantId,
    companyId: employment.companyId,
    action: "EMPLOYMENT_EVENT_APPLIED",
    entityType: "EmploymentEvent",
    entityId: event.id,
    before,
    after: { request, applied },
    reason: event.reason,
  });
  return updated;
}

type WorkflowOutcome = "REJECTED" | "CANCELLED";
type SyncEmploymentEventWorkflowOutcomeInput = {
  instance: Pick<
    WorkflowInstance,
    "id" | "tenantId" | "companyId" | "type" | "entityType" | "entityId"
  >;
  actor: ActorContext;
  outcome: WorkflowOutcome;
  reason?: string | null;
};
/**
 * Projects a rejected or cancelled EMPLOYMENT_EVENT workflow onto its linked
 * EmploymentEvent row in the caller's transaction. Only pending (or scheduled,
 * for cancellation) events change state; already-applied events are left
 * untouched.
 */
export async function syncEmploymentEventWorkflowOutcome(
  tx: Prisma.TransactionClient,
  input: SyncEmploymentEventWorkflowOutcomeInput,
): Promise<void> {
  const instance = input.instance;
  if (instance.type !== "EMPLOYMENT_EVENT") return;
  if (instance.entityType !== "EmploymentEvent") return;
  const event = await tx.employmentEvent.findFirst({
    where: { id: instance.entityId, tenantId: instance.tenantId },
  });
  if (!event) return;
  if (input.outcome === "REJECTED") {
    if (event.status !== "PENDING_APPROVAL") return;
  } else if (
    event.status !== "PENDING_APPROVAL" &&
    event.status !== "SCHEDULED"
  ) {
    return;
  }
  const nextStatus = input.outcome === "REJECTED" ? "REJECTED" : "CANCELLED";
  await tx.employmentEvent.update({
    where: { id: event.id },
    data: { status: nextStatus },
  });
  await writeAudit(tx, {
    ctx: input.actor,
    tenantId: event.tenantId,
    companyId: instance.companyId,
    action:
      nextStatus === "REJECTED"
        ? "EMPLOYMENT_EVENT_REJECTED"
        : "EMPLOYMENT_EVENT_CANCELLED",
    entityType: "EmploymentEvent",
    entityId: event.id,
    before: { status: event.status },
    after: { status: nextStatus },
    reason:
      input.reason ??
      (nextStatus === "REJECTED" ? "workflow_rejected" : "workflow_cancelled"),
  });
}
/**
 * Workflow completion handler for EMPLOYMENT_EVENT. Applies immediately when
 * the effective date is due, otherwise leaves the event SCHEDULED for the
 * employment.applyScheduledEvents job.
 */
export async function applyEmploymentEventFromCompletion(
  tx: Prisma.TransactionClient,
  context: CompletionHandlerContext,
): Promise<void> {
  const event = await tx.employmentEvent.findFirst({
    where: { id: context.instance.entityId, tenantId: context.tenantId },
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
  });
  if (!event) throw domainError("NOT_FOUND");
  if (event.status === "APPLIED") return;
  if (event.status !== "PENDING_APPROVAL" && event.status !== "SCHEDULED") {
    throw employeeModuleError(
      "CONFLICT_STATE",
      409,
      { status: "not_applicable" },
      "Employment event cannot be applied in its current state.",
    );
  }
  const timezone =
    event.employee?.employment?.company?.timezone ??
    event.tenant?.defaultTimezone ??
    null;
  if (!isEffectiveDateDue(event.effectiveDate, context.completedAt, timezone)) {
    await tx.employmentEvent.update({
      where: { id: event.id },
      data: { status: "SCHEDULED" },
    });
    return;
  }
  await applyEmploymentEvent(tx, {
    event,
    actor: context.actor,
    appliedAt: context.completedAt,
  });
}
