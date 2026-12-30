import type { Prisma } from "@/generated/prisma/client";
import type { ActorContext } from "@/lib/identity/actor-core";
import { can } from "@/lib/identity/authorize";
import {
  assertEmployeeInScope,
  employeeScopeWhere,
  resolveActorEmployeeId,
  type ScopeDb,
} from "@/lib/identity/scope";
import { writeAudit } from "@/lib/audit/write";
import { notify } from "@/lib/notifications/notify";
import { getConfig } from "@/lib/platform/config";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError } from "@/lib/platform/errors";
import { hashRequest, withIdempotency } from "@/lib/platform/idempotency";
import { logUnexpectedError } from "@/lib/platform/logging";
import { dispatchEvents } from "@/lib/platform/outbox";
import { projectLeaveCancellation } from "@/lib/attendance/leave-request-completion";
import {
  getOrCreateLeaveBalance,
  grantLeaveBalance,
  reserveLeaveBalance,
} from "@/lib/attendance/leave-balances";
import {
  computeAvailable,
  monthlyAccrualAmount,
  roundLeaveAmount,
  toLeaveNumber,
} from "@/lib/attendance/leave-calc";
import { resolveEffectiveLeaveQuota } from "@/lib/attendance/employee-policies";
import {
  assertLeaveWritable,
  leaveError,
  requireLeavePermission,
} from "@/lib/attendance/leave-errors";
import {
  buildLeaveApprovalTierSteps,
  computeLeaveDateCalculation,
  formatCalendarDate,
  isHalfDayValidForRange,
  isLeaveAttachmentRequired,
  isLeaveEmploymentTypeEligible,
  MAX_LEAVE_RANGE_DAYS,
  normalizeLeaveHolidays,
  normalizeWorkingWeek,
  parseCalendarDate,
  projectedLeaveAvailable,
  todayCalendarDateInTimeZone,
} from "@/lib/attendance/leave-request-policy";
import {
  cancelLeaveRequestSchema,
  createLeaveRequestSchema,
  decideLeaveRequestSchema,
  leaveRequestValidationFields,
  type CancelLeaveRequestInput,
  type CreateLeaveRequestInput,
  type CreateLeaveRequestParsed,
  type DecideLeaveRequestInput,
} from "@/lib/attendance/leave-request-schemas";
import { parseWorkflowDefinitionConfig } from "@/lib/workflow/definitions";
import { findActiveDelegation } from "@/lib/workflow/delegation";
import { act, cancelWorkflow, startWorkflow } from "@/lib/workflow/engine";
import { workflowError } from "@/lib/workflow/errors";

type LeaveRequestWithType = Prisma.LeaveRequestGetPayload<{
  include: { leaveType: true };
}>;

type LeaveRequestMutationOptions = {
  tx?: Prisma.TransactionClient;
  idempotencyKey?: string;
  scopeKey?: string;
};

type LeaveRequestListFilters = {
  status?: string;
  employeeId?: string;
  leaveTypeId?: string;
  from?: string;
  to?: string;
  limit?: number;
  cursor?: string;
};

const LEAVE_REQUEST_STATUSES = [
  "DRAFT",
  "SUBMITTED",
  "IN_REVIEW",
  "APPROVED",
  "REJECTED",
  "RETURNED",
  "COMPLETED",
  "CANCELLED",
] as const;

async function dispatchEventsBestEffort(): Promise<void> {
  try {
    await dispatchEvents();
  } catch (error) {
    logUnexpectedError("leave.outbox", error);
  }
}

async function runLeaveRequestMutation<T>(
  actor: ActorContext,
  payload: unknown,
  options: LeaveRequestMutationOptions | undefined,
  status: number,
  run: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  if (options?.tx) return run(options.tx);
  const prisma = getPlatformPrisma();
  let result: T;
  if (options?.idempotencyKey !== undefined) {
    const key = options.idempotencyKey.trim();
    if (!key) {
      throw domainError("VALIDATION_FAILED", {
        idempotencyKey: "must_not_be_empty",
      });
    }
    const idempotent = await withIdempotency(
      prisma,
      {
        tenantId: actor.tenantId,
        scopeKey: options.scopeKey ?? "POST /api/v1/leave/requests",
        key,
        requestHash: hashRequest(payload),
      },
      async (tx) => ({ status, body: await run(tx) }),
    );
    result = idempotent.body;
  } else {
    result = await prisma.$transaction(run);
  }
  await dispatchEventsBestEffort();
  return result;
}

function definitionScopeCompany(config: unknown): string | null {
  if (!config || typeof config !== "object" || Array.isArray(config)) {
    return null;
  }
  const value = (config as Record<string, unknown>).scopeCompanyId;
  return typeof value === "string" && value.trim().length > 0
    ? value.trim()
    : null;
}

type ParsedWorkflowConfig = ReturnType<typeof parseWorkflowDefinitionConfig>;

function workflowConfigKey(config: ParsedWorkflowConfig): string {
  return JSON.stringify({
    steps: config.steps.map((step) => ({
      key: step.key,
      mode: step.mode,
      approverSource: step.approverSource,
      roleCode: step.roleCode ?? null,
      userId: step.userId ?? null,
      assigneeStrategy: step.assigneeStrategy,
      slaHours: step.slaHours ?? null,
      escalateAfterHours: step.escalateAfterHours ?? null,
      escalationRoleCode: step.escalationRoleCode ?? null,
    })),
    allowSelfApproval: config.allowSelfApproval,
    scopeCompanyId: config.scopeCompanyId ?? null,
  });
}

async function findLeaveTierConfigRow(
  tx: Prisma.TransactionClient,
  tenantId: string,
  companyId: string | null,
) {
  const now = new Date();
  if (companyId) {
    const companyRow = await tx.configEntry.findFirst({
      where: {
        tenantId,
        companyId,
        area: "LEAVE",
        key: "approval_tiers",
        effectiveFrom: { lte: now },
      },
      orderBy: [{ effectiveFrom: "desc" }, { createdAt: "desc" }],
    });
    if (companyRow) return companyRow;
  }
  return tx.configEntry.findFirst({
    where: {
      tenantId,
      companyId: null,
      area: "LEAVE",
      key: "approval_tiers",
      effectiveFrom: { lte: now },
    },
    orderBy: [{ effectiveFrom: "desc" }, { createdAt: "desc" }],
  });
}

async function ensureActiveLeaveDefinition(
  tx: Prisma.TransactionClient,
  actor: ActorContext,
  tenantId: string,
  companyId: string | null,
) {
  const lockTx = tx as unknown as { $executeRawUnsafe?: unknown };
  if (typeof lockTx.$executeRawUnsafe === "function") {
    await tx.$executeRawUnsafe(
      "SELECT pg_advisory_xact_lock(hashtext($1))",
      `leave-definition:${tenantId}`,
    );
  }
  const activeRows = await tx.workflowDefinition.findMany({
    where: { tenantId, type: "LEAVE_REQUEST", active: true },
    orderBy: [{ version: "desc" }, { createdAt: "desc" }],
  });
  const tiersValue = await getConfig<unknown>(
    tenantId,
    companyId,
    "LEAVE",
    "approval_tiers",
    tx,
  );
  const baseTiersValue =
    companyId !== null
      ? await getConfig<unknown>(tenantId, null, "LEAVE", "approval_tiers", tx)
      : tiersValue;
  let desiredConfig: ParsedWorkflowConfig;
  let companySpecific = false;
  try {
    const companySteps = buildLeaveApprovalTierSteps(tiersValue);
    const baseSteps = buildLeaveApprovalTierSteps(baseTiersValue);
    const companyNoScope = parseWorkflowDefinitionConfig({
      steps: companySteps,
      allowSelfApproval: false,
    });
    const baseNoScope = parseWorkflowDefinitionConfig({
      steps: baseSteps,
      allowSelfApproval: false,
    });
    companySpecific =
      companyId !== null &&
      workflowConfigKey(companyNoScope) !== workflowConfigKey(baseNoScope);
    desiredConfig = parseWorkflowDefinitionConfig({
      steps: companySpecific ? companySteps : baseSteps,
      allowSelfApproval: false,
      ...(companySpecific && companyId ? { scopeCompanyId: companyId } : {}),
    });
  } catch {
    throw domainError("VALIDATION_FAILED", {
      approval_tiers: "invalid_tiers",
    });
  }
  const targetScope = companySpecific && companyId ? companyId : null;
  const desiredKey = workflowConfigKey(desiredConfig);
  if (!targetScope && companyId) {
    const staleScopedIds = activeRows
      .filter((row) => definitionScopeCompany(row.config) === companyId)
      .map((row) => row.id);
    if (staleScopedIds.length > 0) {
      await tx.workflowDefinition.updateMany({
        where: { id: { in: staleScopedIds } },
        data: { active: false },
      });
    }
  }
  const existing = activeRows.find(
    (row) => definitionScopeCompany(row.config) === targetScope,
  );
  let existingConfig: ParsedWorkflowConfig | null = null;
  if (existing) {
    try {
      existingConfig = parseWorkflowDefinitionConfig(existing.config);
    } catch {
      existingConfig = null;
    }
  }
  if (existing && existingConfig) {
    const existingKey = workflowConfigKey(existingConfig);
    if (
      existingKey === desiredKey &&
      existingConfig.allowSelfApproval === false
    ) {
      return existing;
    }
    const configRow = await findLeaveTierConfigRow(tx, tenantId, targetScope);
    let shouldKeepActive: boolean;
    if (existingConfig.allowSelfApproval === true) {
      shouldKeepActive = false;
    } else if (targetScope) {
      shouldKeepActive =
        configRow !== null &&
        existing.updatedAt.getTime() >= configRow.createdAt.getTime();
    } else if (!configRow) {
      shouldKeepActive = true;
    } else {
      shouldKeepActive =
        existing.updatedAt.getTime() >= configRow.createdAt.getTime();
    }
    if (shouldKeepActive) return existing;
  }
  const deactivateIds = activeRows
    .filter((row) => definitionScopeCompany(row.config) === targetScope)
    .map((row) => row.id);
  if (deactivateIds.length > 0) {
    await tx.workflowDefinition.updateMany({
      where: { id: { in: deactivateIds } },
      data: { active: false },
    });
  }
  const latest = await tx.workflowDefinition.findFirst({
    where: { tenantId, type: "LEAVE_REQUEST" },
    orderBy: [{ version: "desc" }],
    select: { version: true },
  });
  const created = await tx.workflowDefinition.create({
    data: {
      tenantId,
      type: "LEAVE_REQUEST",
      version: (latest?.version ?? 0) + 1,
      config: desiredConfig,
      active: true,
    },
  });
  if (existing || targetScope !== null) {
    await writeAudit(tx, {
      ctx: actor,
      tenantId,
      action: "WORKFLOW_DEFINITION_UPDATED",
      entityType: "WorkflowDefinition",
      entityId: created.id,
      before: existing
        ? {
            id: existing.id,
            version: existing.version,
            active: existing.active,
          }
        : undefined,
      after: {
        id: created.id,
        type: "LEAVE_REQUEST",
        version: created.version,
        active: created.active,
        config: desiredConfig,
      },
      reason: "leave_approval_tiers_sync",
    });
  }
  return created;
}
function balanceAvailable(balance: {
  opening: unknown;
  granted: unknown;
  carriedForward: unknown;
  used: unknown;
  pending: unknown;
  expired: unknown;
}): number {
  return computeAvailable({
    opening: toLeaveNumber(balance.opening),
    granted: toLeaveNumber(balance.granted),
    carriedForward: toLeaveNumber(balance.carriedForward),
    used: toLeaveNumber(balance.used),
    pending: toLeaveNumber(balance.pending),
    expired: toLeaveNumber(balance.expired),
  });
}

function serializeLeaveRequestSummary(row: LeaveRequestWithType) {
  return {
    id: row.id,
    tenantId: row.tenantId,
    employeeId: row.employeeId,
    leaveTypeId: row.leaveTypeId,
    leaveType: {
      id: row.leaveType.id,
      code: row.leaveType.code,
      name: row.leaveType.name,
      unit: row.leaveType.unit,
      paid: row.leaveType.paid,
      payrollImpact: row.leaveType.payrollImpact,
      requiresAttachment: row.leaveType.requiresAttachment,
    },
    startDate: formatCalendarDate(row.startDate),
    endDate: formatCalendarDate(row.endDate),
    daysRequested: roundLeaveAmount(toLeaveNumber(row.daysRequested)),
    reason: row.reason,
    attachmentDocumentId: row.attachmentDocumentId,
    status: row.status,
    workflowInstanceId: row.workflowInstanceId,
    requestedBy: row.requestedBy,
    decidedAt: row.decidedAt ? row.decidedAt.toISOString() : null,
    cancelledAt: row.cancelledAt ? row.cancelledAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

async function loadLeaveRequestDetail(
  db: Prisma.TransactionClient,
  row: LeaveRequestWithType,
) {
  let workflow: {
    id: string;
    status: string;
    currentStep: string | null;
    requestedBy: string;
    startedAt: string;
    completedAt: string | null;
    cancelledAt: string | null;
    actions: Array<{
      action: string;
      actorUserId: string;
      comment: string | null;
      delegatedFromUserId: string | null;
      createdAt: string;
    }>;
  } | null = null;
  if (row.workflowInstanceId) {
    const instance = await db.workflowInstance.findFirst({
      where: { id: row.workflowInstanceId, tenantId: row.tenantId },
      include: {
        actions: {
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        },
      },
    });
    if (instance) {
      workflow = {
        id: instance.id,
        status: instance.status,
        currentStep: instance.currentStep,
        requestedBy: instance.requestedBy,
        startedAt: instance.startedAt.toISOString(),
        completedAt: instance.completedAt
          ? instance.completedAt.toISOString()
          : null,
        cancelledAt: instance.cancelledAt
          ? instance.cancelledAt.toISOString()
          : null,
        actions: instance.actions.map((actionRow) => ({
          action: actionRow.action,
          actorUserId: actionRow.actorUserId,
          comment: actionRow.comment,
          delegatedFromUserId: actionRow.delegatedFromUserId,
          createdAt: actionRow.createdAt.toISOString(),
        })),
      };
    }
  }
  return { ...serializeLeaveRequestSummary(row), workflow };
}

async function getEmployeeCompanyId(
  tx: Prisma.TransactionClient,
  employeeId: string,
): Promise<string | null> {
  const employee = await tx.employee.findUnique({
    where: { id: employeeId },
    select: { companyId: true },
  });
  return employee?.companyId ?? null;
}

function parseCreateInput(
  input: CreateLeaveRequestInput,
): CreateLeaveRequestParsed {
  const result = createLeaveRequestSchema.safeParse(input);
  if (!result.success) {
    throw domainError(
      "VALIDATION_FAILED",
      leaveRequestValidationFields(result.error.issues, "body"),
    );
  }
  return result.data;
}

export async function submitLeave(
  actor: ActorContext,
  input: CreateLeaveRequestInput,
  options?: LeaveRequestMutationOptions,
) {
  if (!actor?.tenantId) throw domainError("UNAUTHORIZED");
  assertLeaveWritable(actor);
  const parsed = parseCreateInput(input);
  return runLeaveRequestMutation(actor, input, options, 201, async (tx) => {
    const selfEmployeeId = await resolveActorEmployeeId(
      actor,
      tx as unknown as ScopeDb,
    );
    const targetEmployeeId =
      (typeof parsed.employeeId === "string" ? parsed.employeeId.trim() : "") ||
      selfEmployeeId;
    if (!targetEmployeeId) {
      throw domainError(
        "FORBIDDEN_SCOPE",
        { employeeId: "not_linked" },
        "No employee record is linked to the actor.",
      );
    }
    const isSelf =
      selfEmployeeId !== null && targetEmployeeId === selfEmployeeId;
    const overrideReasonText =
      typeof parsed.overrideReason === "string"
        ? parsed.overrideReason.trim()
        : "";
    if (isSelf) {
      requireLeavePermission(actor, ["hris.leave.request"], {
        tenantId: actor.tenantId,
      });
    } else {
      const tokenAllowed = can(actor, "hris.leave.override", {
        tenantId: actor.tenantId,
      });
      if (!tokenAllowed || overrideReasonText.length === 0) {
        throw leaveError(
          "OVERRIDE_FORBIDDEN",
          403,
          overrideReasonText.length === 0
            ? { overrideReason: "required" }
            : { override: "forbidden" },
        );
      }
    }
    const employee = await tx.employee.findUnique({
      where: { id: targetEmployeeId },
      select: {
        id: true,
        tenantId: true,
        companyId: true,
        employment: {
          select: {
            employmentType: { select: { code: true } },
          },
        },
        company: { select: { timezone: true } },
        tenant: { select: { defaultTimezone: true } },
      },
    });
    if (!employee) throw domainError("NOT_FOUND");
    if (employee.tenantId !== actor.tenantId) {
      throw domainError("TENANT_SCOPE_VIOLATION");
    }
    if (!isSelf) {
      const companyAllowed = can(actor, "hris.leave.override", {
        tenantId: actor.tenantId,
        companyId: employee.companyId,
      });
      if (!companyAllowed) {
        throw leaveError("OVERRIDE_FORBIDDEN", 403, {
          override: "forbidden",
        });
      }
      await assertEmployeeInScope(actor, employee.id, tx as unknown as ScopeDb);
    }
    const leaveType = await tx.leaveType.findUnique({
      where: { id: parsed.leaveTypeId },
    });
    if (!leaveType) throw domainError("NOT_FOUND");
    if (leaveType.tenantId !== actor.tenantId) {
      throw domainError("TENANT_SCOPE_VIOLATION");
    }
    if (!leaveType.active) {
      throw leaveError("LEAVE_TYPE_INACTIVE", 422, {
        leaveTypeId: "inactive",
      });
    }
    if (
      !isLeaveEmploymentTypeEligible(
        leaveType.eligibleEmploymentTypes,
        employee.employment?.employmentType?.code ?? null,
      )
    ) {
      throw leaveError("LEAVE_TYPE_NOT_ELIGIBLE", 422, {
        leaveTypeId: "not_eligible",
      });
    }
    const startDate = parseCalendarDate(parsed.startDate);
    const endDate = parseCalendarDate(parsed.endDate);
    if (!startDate) {
      throw domainError("VALIDATION_FAILED", {
        startDate: "validation.invalidDate",
      });
    }
    if (!endDate) {
      throw domainError("VALIDATION_FAILED", {
        endDate: "validation.invalidDate",
      });
    }
    if (endDate.getTime() < startDate.getTime()) {
      throw domainError("VALIDATION_FAILED", {
        endDate: "must_be_on_or_after_start_date",
      });
    }
    const spanDays =
      Math.floor((endDate.getTime() - startDate.getTime()) / 86_400_000) + 1;
    if (spanDays > MAX_LEAVE_RANGE_DAYS) {
      throw domainError("VALIDATION_FAILED", {
        endDate: "range_too_large",
      });
    }
    if (parsed.halfDay === true) {
      if (leaveType.unit !== "DAY") {
        throw domainError("VALIDATION_FAILED", {
          halfDay: "only_for_day_unit",
        });
      }
      if (!isHalfDayValidForRange(startDate, endDate)) {
        throw domainError("VALIDATION_FAILED", {
          halfDay: "single_day_only",
        });
      }
    }
    if (leaveType.unit === "HOUR") {
      if (parsed.hours === undefined) {
        throw domainError("VALIDATION_FAILED", { hours: "required" });
      }
    } else if (parsed.hours !== undefined) {
      throw domainError("VALIDATION_FAILED", {
        hours: "not_allowed_for_day_unit",
      });
    }
    const [workingWeekValue, holidaysValue, allowBackdatedValue] =
      await Promise.all([
        getConfig<unknown>(
          actor.tenantId,
          employee.companyId,
          "EMPLOYMENT",
          "working_week",
          tx,
        ),
        getConfig<unknown>(
          actor.tenantId,
          employee.companyId,
          "ATTENDANCE",
          "holidays",
          tx,
        ),
        getConfig<unknown>(
          actor.tenantId,
          employee.companyId,
          "LEAVE",
          "allow_backdated",
          tx,
        ),
      ]);
    const timezone =
      employee.company?.timezone ??
      employee.tenant?.defaultTimezone ??
      "Asia/Jakarta";
    if (allowBackdatedValue === false) {
      const today = todayCalendarDateInTimeZone(new Date(), timezone);
      if (formatCalendarDate(startDate) < today) {
        throw leaveError("BACKDATING_NOT_ALLOWED", 422, {
          startDate: "backdating_not_allowed",
        });
      }
    }
    const calculation = computeLeaveDateCalculation({
      startDate,
      endDate,
      workingWeek: normalizeWorkingWeek(workingWeekValue),
      holidays: normalizeLeaveHolidays(holidaysValue),
      unit: leaveType.unit,
      halfDay: parsed.halfDay === true,
      hours: parsed.hours,
    });
    if (calculation.daysRequested <= 0 || calculation.leaveDates.length === 0) {
      throw leaveError("NO_WORKING_DAYS", 422, {
        startDate: "no_working_days",
      });
    }
    const attachmentDocumentId =
      typeof parsed.attachmentDocumentId === "string"
        ? parsed.attachmentDocumentId.trim()
        : null;
    if (attachmentDocumentId) {
      const document = await tx.document.findUnique({
        where: { id: attachmentDocumentId },
        select: { id: true, tenantId: true },
      });
      if (!document) throw domainError("NOT_FOUND");
      if (document.tenantId !== actor.tenantId) {
        throw domainError("TENANT_SCOPE_VIOLATION");
      }
    }
    if (
      !attachmentDocumentId &&
      isLeaveAttachmentRequired(leaveType, calculation.daysRequested)
    ) {
      throw leaveError("ATTACHMENT_REQUIRED", 422, {
        attachmentDocumentId: "required",
      });
    }
    try {
      await tx.$executeRawUnsafe(
        "SELECT pg_advisory_xact_lock(hashtext($1))",
        `leave-request:${actor.tenantId}:${employee.id}`,
      );
    } catch {
      // Non-Postgres/mocked transaction clients skip the advisory lock.
    }
    const overlap = await tx.leaveRequest.findFirst({
      where: {
        tenantId: actor.tenantId,
        employeeId: employee.id,
        status: {
          in: ["SUBMITTED", "IN_REVIEW", "RETURNED", "APPROVED", "COMPLETED"],
        },
        startDate: { lte: endDate },
        endDate: { gte: startDate },
      },
      select: { id: true },
    });
    if (overlap) {
      throw leaveError("LEAVE_OVERLAP", 409, {
        startDate: "overlap",
      });
    }
    const daysRequested = roundLeaveAmount(calculation.daysRequested);
    const request = await tx.leaveRequest.create({
      data: {
        tenantId: actor.tenantId,
        employeeId: employee.id,
        leaveTypeId: leaveType.id,
        startDate,
        endDate,
        daysRequested,
        reason: parsed.reason,
        attachmentDocumentId,
        status: "SUBMITTED",
        requestedBy: actor.userId,
      },
    });
    const currentYear = Number(
      todayCalendarDateInTimeZone(new Date(), timezone).slice(0, 4),
    );
    for (const allocation of calculation.perYear) {
      const effectiveQuota = await resolveEffectiveLeaveQuota(tx, {
        tenantId: actor.tenantId,
        employeeId: employee.id,
        leaveTypeId: leaveType.id,
        periodYear: allocation.periodYear,
        leaveTypeAnnualQuota: leaveType.annualQuota,
      });
      const enforceBalance = effectiveQuota.annualQuota !== null;
      const existingBalance = await tx.leaveBalance.findUnique({
        where: {
          employeeId_leaveTypeId_periodYear: {
            employeeId: employee.id,
            leaveTypeId: leaveType.id,
            periodYear: allocation.periodYear,
          },
        },
      });
      let balance = await getOrCreateLeaveBalance(tx, {
        tenantId: actor.tenantId,
        employeeId: employee.id,
        leaveTypeId: leaveType.id,
        periodYear: allocation.periodYear,
      });
      if (
        !existingBalance &&
        enforceBalance &&
        effectiveQuota.annualQuota !== null &&
        allocation.periodYear > currentYear
      ) {
        const latestLeaveDateInYear = calculation.leaveDates
          .filter((date) => date.getUTCFullYear() === allocation.periodYear)
          .sort((a, b) => a.getTime() - b.getTime())
          .at(-1);
        const projected = projectedLeaveAvailable({
          periodYear: allocation.periodYear,
          currentYear,
          annualQuota: effectiveQuota.annualQuota,
          accrualMethod: leaveType.accrualMethod,
          latestLeaveDateInYear: latestLeaveDateInYear ?? null,
        });
        if (projected !== null && projected > 0) {
          if (leaveType.accrualMethod === "MONTHLY") {
            const monthly = monthlyAccrualAmount(effectiveQuota.annualQuota);
            let grantedSoFar = 0;
            const monthCount = latestLeaveDateInYear
              ? latestLeaveDateInYear.getUTCMonth() + 1
              : 1;
            for (let month = 1; month <= monthCount; month += 1) {
              const remaining = roundLeaveAmount(
                effectiveQuota.annualQuota - grantedSoFar,
              );
              const grant = roundLeaveAmount(Math.min(monthly, remaining));
              if (grant <= 0) break;
              await grantLeaveBalance(tx, {
                balanceId: balance.id,
                days: grant,
                reason: `Projected monthly accrual ${allocation.periodYear}-${String(month).padStart(2, "0")}`,
                referenceType: "LEAVE_ACCRUAL",
                referenceId: `${allocation.periodYear}-${String(month).padStart(2, "0")}`,
              });
              grantedSoFar = roundLeaveAmount(grantedSoFar + grant);
            }
          } else {
            await grantLeaveBalance(tx, {
              balanceId: balance.id,
              days: projected,
              reason:
                leaveType.accrualMethod === "ANNUAL_GRANT"
                  ? `Projected annual grant ${allocation.periodYear}`
                  : `Projected leave entitlement ${allocation.periodYear}`,
              referenceType:
                leaveType.accrualMethod === "ANNUAL_GRANT"
                  ? "LEAVE_ACCRUAL"
                  : "LEAVE_TYPE_INITIAL",
              referenceId:
                leaveType.accrualMethod === "ANNUAL_GRANT"
                  ? `${allocation.periodYear}`
                  : `${leaveType.code}:${allocation.periodYear}`,
            });
          }
          balance = await tx.leaveBalance.findUniqueOrThrow({
            where: { id: balance.id },
          });
        }
      }
      if (
        enforceBalance &&
        balanceAvailable(balance) + 1e-9 < allocation.days
      ) {
        throw leaveError("INSUFFICIENT_LEAVE_BALANCE", 422, {
          available: "insufficient",
        });
      }
      await reserveLeaveBalance(tx, {
        balanceId: balance.id,
        days: allocation.days,
        reason: "leave_request_submitted",
        referenceType: "LEAVE_REQUEST",
        referenceId: request.id,
        enforceAvailable: enforceBalance,
      });
    }
    await writeAudit(tx, {
      ctx: actor,
      tenantId: actor.tenantId,
      companyId: employee.companyId,
      action: "LEAVE_REQUESTED",
      entityType: "LeaveRequest",
      entityId: request.id,
      after: {
        status: "SUBMITTED",
        employeeId: employee.id,
        leaveTypeId: leaveType.id,
        startDate: formatCalendarDate(startDate),
        endDate: formatCalendarDate(endDate),
        daysRequested,
        allocations: calculation.perYear,
        override: !isSelf,
        requestedBy: actor.userId,
      },
      reason: isSelf ? null : overrideReasonText,
    });
    await ensureActiveLeaveDefinition(
      tx,
      actor,
      actor.tenantId,
      employee.companyId,
    );
    const started = await startWorkflow(
      actor,
      {
        type: "LEAVE_REQUEST",
        entityType: "LeaveRequest",
        entityId: request.id,
        companyId: employee.companyId,
        requesterEmployeeId: employee.id,
        payload: {
          requestId: request.id,
          employeeId: employee.id,
          leaveTypeId: leaveType.id,
          daysRequested,
          halfDay: parsed.halfDay === true,
          hours: parsed.hours,
          allocations: calculation.perYear,
          leaveDates: calculation.leaveDates.map(formatCalendarDate),
          timezone,
          override: !isSelf,
        },
      },
      { tx },
    );
    const updated = await tx.leaveRequest.update({
      where: { id: request.id },
      data: { workflowInstanceId: started.id },
      include: { leaveType: true },
    });
    const pendingTasks =
      started.status === "IN_REVIEW"
        ? await tx.workflowTask.findMany({
            where: { instanceId: started.id, status: "PENDING" },
            select: { assigneeUserId: true },
          })
        : [];
    const recipients = [
      actor.userId,
      ...pendingTasks
        .map((task) => task.assigneeUserId)
        .filter((id): id is string => typeof id === "string" && id.length > 0),
    ];
    await notify(
      {
        tenantId: actor.tenantId,
        userIds: recipients,
        templateCode: "leave.submitted",
        variables: {
          leave_request_id: request.id,
          employee_id: employee.id,
          start_date: formatCalendarDate(startDate),
          end_date: formatCalendarDate(endDate),
        },
      },
      tx,
    );
    return loadLeaveRequestDetail(tx, updated);
  });
}

export async function decideLeave(
  actor: ActorContext,
  requestId: string,
  input: DecideLeaveRequestInput,
  options?: LeaveRequestMutationOptions,
) {
  if (!actor?.tenantId) throw domainError("UNAUTHORIZED");
  assertLeaveWritable(actor);
  if (typeof requestId !== "string" || requestId.trim().length === 0) {
    throw domainError("NOT_FOUND");
  }
  const parsedResult = decideLeaveRequestSchema.safeParse(input);
  if (!parsedResult.success) {
    throw domainError(
      "VALIDATION_FAILED",
      leaveRequestValidationFields(parsedResult.error.issues, "body"),
    );
  }
  const parsed = parsedResult.data;
  return runLeaveRequestMutation(
    actor,
    { requestId, ...input },
    options,
    200,
    async (tx) => {
      const request = await tx.leaveRequest.findUnique({
        where: { id: requestId },
        include: { leaveType: true },
      });
      if (!request) throw domainError("NOT_FOUND");
      if (request.tenantId !== actor.tenantId) {
        throw domainError("TENANT_SCOPE_VIOLATION");
      }
      const companyId = await getEmployeeCompanyId(tx, request.employeeId);
      requireLeavePermission(actor, ["hris.leave.approve"], {
        tenantId: actor.tenantId,
        companyId,
      });
      if (actor.userId === request.requestedBy) {
        throw workflowError("SELF_APPROVAL_FORBIDDEN", 403);
      }
      const actorEmployeeId = await resolveActorEmployeeId(
        actor,
        tx as unknown as ScopeDb,
      );
      if (actorEmployeeId && actorEmployeeId === request.employeeId) {
        throw workflowError("SELF_APPROVAL_FORBIDDEN", 403);
      }
      if (request.status !== "SUBMITTED" && request.status !== "IN_REVIEW") {
        throw domainError("CONFLICT_STATE", { status: "not_pending" });
      }
      if (!request.workflowInstanceId) {
        throw domainError("CONFLICT_STATE", { workflow: "missing" });
      }
      const comment =
        typeof parsed.comment === "string" ? parsed.comment.trim() : "";
      if (
        (parsed.action === "REJECT" || parsed.action === "RETURN") &&
        comment.length === 0
      ) {
        throw workflowError("COMMENT_REQUIRED", 422, {
          comment: "comment_required",
        });
      }
      const instance = await tx.workflowInstance.findFirst({
        where: { id: request.workflowInstanceId, tenantId: actor.tenantId },
        select: { id: true, status: true },
      });
      if (!instance) {
        throw domainError("CONFLICT_STATE", { workflow: "missing" });
      }
      if (instance.status !== "IN_REVIEW") {
        throw domainError("CONFLICT_STATE", { workflow: "not_in_review" });
      }
      const now = new Date();
      let task: { id: string; assigneeUserId: string | null } | null = null;
      if (parsed.taskId) {
        const explicit = await tx.workflowTask.findFirst({
          where: {
            id: parsed.taskId,
            tenantId: actor.tenantId,
            instanceId: instance.id,
          },
          select: { id: true, assigneeUserId: true, status: true },
        });
        if (!explicit) throw domainError("NOT_FOUND");
        if (explicit.status !== "PENDING") {
          throw domainError("CONFLICT_STATE", { task: "not_pending" });
        }
        task = { id: explicit.id, assigneeUserId: explicit.assigneeUserId };
      } else {
        const pending = await tx.workflowTask.findMany({
          where: {
            instanceId: instance.id,
            tenantId: actor.tenantId,
            status: "PENDING",
          },
          orderBy: [{ dueAt: "asc" }, { createdAt: "asc" }, { id: "asc" }],
          select: { id: true, assigneeUserId: true },
        });
        const direct = pending.find(
          (candidate) => candidate.assigneeUserId === actor.userId,
        );
        if (direct) {
          task = direct;
        } else {
          const delegated: typeof pending = [];
          for (const candidate of pending) {
            if (!candidate.assigneeUserId) continue;
            const delegationId = await findActiveDelegation(tx, {
              tenantId: actor.tenantId,
              delegatorUserId: candidate.assigneeUserId,
              delegateUserId: actor.userId,
              now,
            });
            if (delegationId) delegated.push(candidate);
          }
          if (delegated.length === 1) {
            task = delegated[0];
          } else if (delegated.length > 1) {
            throw domainError("CONFLICT_STATE", { taskId: "ambiguous" });
          } else {
            throw workflowError(
              "FORBIDDEN_SCOPE",
              403,
              undefined,
              "No pending leave task is assigned to the actor.",
            );
          }
        }
      }
      const workflow = await act(
        actor,
        task.id,
        parsed.action,
        comment.length > 0 ? comment : undefined,
        { tx, instanceId: instance.id },
      );
      if (workflow.status === "IN_REVIEW" && request.status === "SUBMITTED") {
        await tx.leaveRequest.update({
          where: { id: request.id },
          data: { status: "IN_REVIEW" },
        });
        await writeAudit(tx, {
          ctx: actor,
          tenantId: request.tenantId,
          companyId,
          action: "LEAVE_REQUEST_IN_REVIEW",
          entityType: "LeaveRequest",
          entityId: request.id,
          before: { status: "SUBMITTED" },
          after: {
            status: "IN_REVIEW",
            currentStep: workflow.currentStep,
          },
        });
      }
      const fresh = await tx.leaveRequest.findUnique({
        where: { id: request.id },
        include: { leaveType: true },
      });
      if (!fresh) throw domainError("NOT_FOUND");
      return loadLeaveRequestDetail(tx, fresh);
    },
  );
}

export async function cancelLeave(
  actor: ActorContext,
  requestId: string,
  input: CancelLeaveRequestInput = {},
  options?: LeaveRequestMutationOptions,
) {
  if (!actor?.tenantId) throw domainError("UNAUTHORIZED");
  assertLeaveWritable(actor);
  if (typeof requestId !== "string" || requestId.trim().length === 0) {
    throw domainError("NOT_FOUND");
  }
  const parsedResult = cancelLeaveRequestSchema.safeParse(input);
  if (!parsedResult.success) {
    throw domainError(
      "VALIDATION_FAILED",
      leaveRequestValidationFields(parsedResult.error.issues, "body"),
    );
  }
  const reasonText =
    typeof parsedResult.data.reason === "string"
      ? parsedResult.data.reason.trim()
      : "";
  return runLeaveRequestMutation(
    actor,
    { requestId, ...input },
    options,
    200,
    async (tx) => {
      const request = await tx.leaveRequest.findUnique({
        where: { id: requestId },
        include: { leaveType: true },
      });
      if (!request) throw domainError("NOT_FOUND");
      if (request.tenantId !== actor.tenantId) {
        throw domainError("TENANT_SCOPE_VIOLATION");
      }
      const companyId = await getEmployeeCompanyId(tx, request.employeeId);
      const resource = { tenantId: actor.tenantId, companyId };
      const hasOverride = can(actor, "hris.leave.override", resource);
      let isOwnRequester =
        actor.userId === request.requestedBy &&
        can(actor, "hris.leave.request", { tenantId: actor.tenantId });
      if (!isOwnRequester) {
        const actorEmployeeId = await resolveActorEmployeeId(
          actor,
          tx as unknown as ScopeDb,
        );
        isOwnRequester =
          actorEmployeeId !== null &&
          actorEmployeeId === request.employeeId &&
          can(actor, "hris.leave.request", { tenantId: actor.tenantId });
      }
      if (!isOwnRequester && !hasOverride) {
        throw workflowError(
          "FORBIDDEN_SCOPE",
          403,
          undefined,
          "Not allowed to cancel this leave request.",
        );
      }
      if (hasOverride && !isOwnRequester) {
        await assertEmployeeInScope(
          actor,
          request.employeeId,
          tx as unknown as ScopeDb,
        );
      }
      if (request.status === "CANCELLED" || request.status === "REJECTED") {
        return loadLeaveRequestDetail(tx, request);
      }
      const postApproved =
        request.status === "APPROVED" || request.status === "COMPLETED";
      if (postApproved && reasonText.length === 0) {
        throw leaveError("REASON_REQUIRED", 422, { reason: "required" });
      }
      const now = new Date();
      let workflowHandled = false;
      if (request.workflowInstanceId) {
        const instance = await tx.workflowInstance.findFirst({
          where: { id: request.workflowInstanceId, tenantId: actor.tenantId },
          select: { id: true },
        });
        if (instance) {
          await cancelWorkflow(
            actor,
            request.workflowInstanceId,
            reasonText.length > 0 ? reasonText : "leave_request_cancelled",
            { tx, now },
          );
          workflowHandled = true;
        }
      }
      if (!workflowHandled) {
        await projectLeaveCancellation(tx, {
          request,
          actor,
          companyId,
          reason: reasonText.length > 0 ? reasonText : null,
          now,
        });
      }
      const fresh = await tx.leaveRequest.findUnique({
        where: { id: request.id },
        include: { leaveType: true },
      });
      if (!fresh) throw domainError("NOT_FOUND");
      return loadLeaveRequestDetail(tx, fresh);
    },
  );
}

export async function listLeaveRequests(
  actor: ActorContext,
  filter: LeaveRequestListFilters = {},
  tx?: Prisma.TransactionClient,
) {
  requireLeavePermission(actor, ["hris.leave.read"], {
    tenantId: actor?.tenantId,
  });
  if (!actor.tenantId) throw domainError("UNAUTHORIZED");
  const db = (tx ?? getPlatformPrisma()) as unknown as Prisma.TransactionClient;
  const scopeDb = db as unknown as ScopeDb;
  const where: Prisma.LeaveRequestWhereInput = { tenantId: actor.tenantId };
  if (filter.employeeId !== undefined) {
    if (
      typeof filter.employeeId !== "string" ||
      filter.employeeId.trim().length === 0
    ) {
      throw domainError("VALIDATION_FAILED", {
        employeeId: "must_not_be_empty",
      });
    }
    const employee = await db.employee.findUnique({
      where: { id: filter.employeeId.trim() },
      select: { id: true, tenantId: true },
    });
    if (!employee) throw domainError("NOT_FOUND");
    if (employee.tenantId !== actor.tenantId) {
      throw domainError("TENANT_SCOPE_VIOLATION");
    }
    await assertEmployeeInScope(actor, employee.id, scopeDb);
    where.employeeId = employee.id;
  } else {
    const scopeWhere = await employeeScopeWhere(actor, scopeDb);
    where.OR = [
      { employee: { is: scopeWhere } },
      { requestedBy: actor.userId },
    ];
  }
  if (filter.status !== undefined) {
    if (
      typeof filter.status !== "string" ||
      !(LEAVE_REQUEST_STATUSES as readonly string[]).includes(filter.status)
    ) {
      throw domainError("VALIDATION_FAILED", { status: "invalid_status" });
    }
    where.status = filter.status as (typeof LEAVE_REQUEST_STATUSES)[number];
  }
  if (filter.leaveTypeId !== undefined) {
    if (
      typeof filter.leaveTypeId !== "string" ||
      filter.leaveTypeId.trim().length === 0
    ) {
      throw domainError("VALIDATION_FAILED", {
        leaveTypeId: "must_not_be_empty",
      });
    }
    where.leaveTypeId = filter.leaveTypeId.trim();
  }
  let fromDate: Date | null = null;
  let toDate: Date | null = null;
  if (filter.from !== undefined && filter.from !== "") {
    fromDate = parseCalendarDate(filter.from);
    if (!fromDate) {
      throw domainError("VALIDATION_FAILED", { from: "invalid_date" });
    }
  }
  if (filter.to !== undefined && filter.to !== "") {
    toDate = parseCalendarDate(filter.to);
    if (!toDate) {
      throw domainError("VALIDATION_FAILED", { to: "invalid_date" });
    }
  }
  if (fromDate && toDate && fromDate.getTime() > toDate.getTime()) {
    throw domainError("VALIDATION_FAILED", {
      to: "must_be_on_or_after_from",
    });
  }
  if (fromDate) where.endDate = { gte: fromDate };
  if (toDate) where.startDate = { lte: toDate };
  const limit = filter.limit ?? 50;
  if (!Number.isInteger(limit) || limit < 1 || limit > 200) {
    throw domainError("VALIDATION_FAILED", { limit: "invalid_limit" });
  }
  const cursor =
    typeof filter.cursor === "string" && filter.cursor.trim().length > 0
      ? filter.cursor.trim()
      : undefined;
  if (cursor) {
    const existing = await db.leaveRequest.findFirst({
      where: { id: cursor, tenantId: actor.tenantId },
      select: { id: true },
    });
    if (!existing) {
      throw domainError("VALIDATION_FAILED", { cursor: "invalid_cursor" });
    }
  }
  const rows = await db.leaveRequest.findMany({
    where,
    include: { leaveType: true },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
  });
  const hasMore = rows.length > limit;
  const data = hasMore ? rows.slice(0, limit) : rows;
  return {
    data: data.map(serializeLeaveRequestSummary),
    nextCursor: hasMore ? (data[data.length - 1]?.id ?? null) : null,
  };
}

export async function getLeaveRequest(
  actor: ActorContext,
  requestId: string,
  tx?: Prisma.TransactionClient,
) {
  requireLeavePermission(actor, ["hris.leave.read"], {
    tenantId: actor?.tenantId,
  });
  if (!actor.tenantId) throw domainError("UNAUTHORIZED");
  if (typeof requestId !== "string" || requestId.trim().length === 0) {
    throw domainError("NOT_FOUND");
  }
  const db = (tx ?? getPlatformPrisma()) as unknown as Prisma.TransactionClient;
  const row = await db.leaveRequest.findUnique({
    where: { id: requestId.trim() },
    include: { leaveType: true },
  });
  if (!row) throw domainError("NOT_FOUND");
  if (row.tenantId !== actor.tenantId) {
    throw domainError("TENANT_SCOPE_VIOLATION");
  }
  if (row.requestedBy !== actor.userId) {
    await assertEmployeeInScope(
      actor,
      row.employeeId,
      db as unknown as ScopeDb,
    );
  }
  return loadLeaveRequestDetail(db, row);
}
