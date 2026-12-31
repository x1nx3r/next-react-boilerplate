import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db/prisma";
import type { ActorContext } from "@/lib/identity/actor-core";
import { can, PermissionError } from "@/lib/identity/authorize";
import {
  employeeScopeWhere,
  resolveActorEmployeeId,
} from "@/lib/identity/scope";
import {
  computeAvailable,
  computeExpiring,
  roundLeaveAmount,
  toLeaveNumber,
} from "@/lib/attendance/leave-calc";
import {
  formatCalendarDate,
  isLeaveEmploymentTypeEligible,
} from "@/lib/attendance/leave-request-policy";
import { getWorkflowInstance } from "@/lib/workflow";
import {
  serializeAttendanceCorrection,
  serializeAttendanceDay,
} from "@/lib/attendance/serialize";
import {
  DEFAULT_ATTENDANCE_TIMEZONE,
  addDaysToDateOnly,
  localDateString,
  localMidnightUtc,
  localMinutesOfInstant,
  resolveWorkDateForInstant,
  utcDateFromDateOnly,
  type PunchShiftWindow,
} from "@/lib/attendance/time";
import { getWorkDayStatus } from "@/lib/attendance/day";
import {
  findScheduleForDate,
  type AttendanceDb,
} from "@/lib/attendance/context";
import type { WorkDayStatus } from "@/lib/attendance/day-computation";
import type {
  CompanyOption,
  DevelopmentPlanApprovalView,
  EmployeeOption,
  EmployeeOrgUnitOption,
  EmploymentEventApprovalView,
  LeaveApprovalDetailView,
  LeaveTypeOption,
  OwnAttendanceContext,
  OwnLeaveBalanceView,
  OwnLeaveRequestView,
  PayrollAdjustmentApprovalView,
} from "./types";
import {
  buildApprovalDisplayDirectory,
  type ApprovalDisplayDirectory,
} from "./approval-display";

export async function listAttendanceCompanies(
  actor: ActorContext,
): Promise<CompanyOption[]> {
  if (!can(actor, "hris.attendance.read") || actor.companyIds.length === 0) {
    return [];
  }
  return prisma.company.findMany({
    where: { tenantId: actor.tenantId, id: { in: actor.companyIds } },
    select: { id: true, code: true, name: true, timezone: true },
    orderBy: { code: "asc" },
  });
}

/** Employees in the actor's attendance scope, labelled for schedule selects. */
export async function listPolicyScopeCompanies(
  actor: ActorContext,
): Promise<CompanyOption[]> {
  if (actor.companyIds.length === 0) return [];
  return prisma.company.findMany({
    where: { tenantId: actor.tenantId, id: { in: actor.companyIds } },
    select: { id: true, code: true, name: true },
    orderBy: { code: "asc" },
  });
}

export async function listAttendanceEmployees(
  actor: ActorContext,
): Promise<EmployeeOption[]> {
  if (!can(actor, "hris.attendance.read")) return [];
  const scope = await employeeScopeWhere(actor);
  const employees = await prisma.employee.findMany({
    where: { AND: [{ tenantId: actor.tenantId }, scope] },
    select: {
      id: true,
      companyId: true,
      employeeCode: true,
      person: { select: { legalName: true } },
    },
    orderBy: { employeeCode: "asc" },
  });
  return employees.map((employee) => ({
    id: employee.id,
    companyId: employee.companyId,
    label: `${employee.employeeCode} — ${employee.person.legalName}`,
  }));
}

export async function listAttendanceOrgUnits(
  actor: ActorContext,
): Promise<EmployeeOrgUnitOption[]> {
  if (!can(actor, "hris.attendance.read") || actor.companyIds.length === 0) {
    return [];
  }
  const units = await prisma.organizationUnit.findMany({
    where: {
      tenantId: actor.tenantId,
      companyId: { in: actor.companyIds },
      status: "ACTIVE",
    },
    select: {
      id: true,
      companyId: true,
      parentId: true,
      code: true,
      name: true,
      type: true,
    },
    orderBy: [{ companyId: "asc" }, { code: "asc" }],
  });
  const byId = new Map(units.map((unit) => [unit.id, unit]));
  const pathFor = (unit: (typeof units)[number]): string => {
    const names: string[] = [];
    const seen = new Set<string>();
    let current: (typeof units)[number] | undefined = unit;
    while (current && !seen.has(current.id)) {
      seen.add(current.id);
      names.unshift(current.name);
      current = current.parentId ? byId.get(current.parentId) : undefined;
    }
    return names.join(" / ");
  };
  return units.map((unit) => ({
    id: unit.id,
    companyId: unit.companyId,
    code: unit.code,
    name: unit.name,
    type: unit.type,
    label: `${pathFor(unit)} · ${unit.code}`,
  }));
}
export async function getOwnAttendanceContext(
  actor: ActorContext,
): Promise<OwnAttendanceContext | null> {
  if (!actor.tenantId) return null;
  const employeeId = await resolveActorEmployeeId(actor);
  if (!employeeId) return null;
  const employee = await prisma.employee.findFirst({
    where: { id: employeeId, tenantId: actor.tenantId },
    select: {
      id: true,
      companyId: true,
      company: { select: { timezone: true } },
      person: { select: { legalName: true } },
    },
  });
  if (!employee) return null;
  const site = await prisma.workSite.findFirst({
    where: {
      tenantId: actor.tenantId,
      companyId: employee.companyId,
      active: true,
    },
    orderBy: [{ name: "asc" }, { id: "asc" }],
    select: { timezone: true },
  });
  const timezone =
    site?.timezone?.trim() ||
    employee.company?.timezone?.trim() ||
    DEFAULT_ATTENDANCE_TIMEZONE;
  return {
    employeeId: employee.id,
    companyId: employee.companyId,
    timezone,
    today: localDateString(new Date(), timezone),
    employeeName: employee.person.legalName,
  };
}

export async function listOwnAttendanceDays(actor: ActorContext, limit = 30) {
  if (!can(actor, "hris.attendance.read")) {
    throw new PermissionError(
      "FORBIDDEN_SCOPE",
      "Missing permission: hris.attendance.read",
    );
  }
  const context = await getOwnAttendanceContext(actor);
  if (!context) return [];
  const take = Math.min(Math.max(limit, 1), 100);
  const rows = await prisma.attendanceDay.findMany({
    where: { tenantId: actor.tenantId, employeeId: context.employeeId },
    orderBy: [{ workDate: "desc" }, { id: "desc" }],
    take,
  });
  return rows.map(serializeAttendanceDay);
}

/** Own today work-day classification (holiday, weekly off, approved leave). */
export async function getOwnTodayWorkDayStatus(
  actor: ActorContext,
  context: OwnAttendanceContext,
): Promise<WorkDayStatus | null> {
  if (!actor.tenantId) return null;
  return getWorkDayStatus(prisma as unknown as AttendanceDb, {
    tenantId: actor.tenantId,
    employeeId: context.employeeId,
    workDate: context.today,
  });
}

/** Own today card row; does not require hris.attendance.read. */
export async function getOwnTodayAttendanceDay(
  actor: ActorContext,
  context: OwnAttendanceContext,
) {
  const workDate = utcDateFromDateOnly(context.today);
  const row = await prisma.attendanceDay.findUnique({
    where: {
      employeeId_workDate: {
        employeeId: context.employeeId,
        workDate,
      },
    },
  });
  if (!row || row.tenantId !== actor.tenantId) return null;
  return serializeAttendanceDay(row);
}

export async function listOwnAttendanceDaysInRange(
  actor: ActorContext,
  fromDate: string,
  toDate: string,
) {
  if (!can(actor, "hris.attendance.read")) {
    throw new PermissionError(
      "FORBIDDEN_SCOPE",
      "Missing permission: hris.attendance.read",
    );
  }
  const from = new Date(`${fromDate}T00:00:00.000Z`);
  const to = new Date(`${toDate}T00:00:00.000Z`);
  if (
    Number.isNaN(from.getTime()) ||
    Number.isNaN(to.getTime()) ||
    from.getTime() > to.getTime()
  ) {
    return [];
  }
  const context = await getOwnAttendanceContext(actor);
  if (!context) return [];
  const rows = await prisma.attendanceDay.findMany({
    where: {
      tenantId: actor.tenantId,
      employeeId: context.employeeId,
      workDate: { gte: from, lte: to },
    },
    orderBy: [{ workDate: "asc" }, { id: "asc" }],
  });
  return rows.map(serializeAttendanceDay);
}

export async function listOwnCorrections(actor: ActorContext, limit = 50) {
  const context = await getOwnAttendanceContext(actor);
  if (!context) return [];
  const take = Math.min(Math.max(limit, 1), 100);
  const rows = await prisma.attendanceCorrection.findMany({
    where: { tenantId: actor.tenantId, employeeId: context.employeeId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take,
  });
  return rows.map(serializeAttendanceCorrection);
}

export async function listOwnLeaveBalances(
  actor: ActorContext,
): Promise<OwnLeaveBalanceView[]> {
  if (!can(actor, "hris.leave.read")) return [];
  const context = await getOwnAttendanceContext(actor);
  if (!context) return [];
  const rows = await prisma.leaveBalance.findMany({
    where: { tenantId: actor.tenantId, employeeId: context.employeeId },
    include: { leaveType: true },
    orderBy: [
      { periodYear: "desc" },
      { leaveType: { code: "asc" } },
      { employeeId: "asc" },
    ],
    take: 100,
  });
  const asOf = new Date();
  const overrides =
    rows.length === 0
      ? []
      : await prisma.employeeLeaveQuotaOverride.findMany({
          where: {
            tenantId: actor.tenantId,
            employeeId: context.employeeId,
            leaveTypeId: {
              in: [...new Set(rows.map((row) => row.leaveTypeId))],
            },
            periodYear: { in: [...new Set(rows.map((row) => row.periodYear))] },
          },
          select: {
            leaveTypeId: true,
            periodYear: true,
            annualQuota: true,
          },
        });
  const overrideMap = new Map(
    overrides.map((row) => [
      `${row.leaveTypeId}|${row.periodYear}`,
      toLeaveNumber(row.annualQuota),
    ]),
  );
  return rows.map((row) => {
    const amounts = {
      opening: toLeaveNumber(row.opening),
      granted: toLeaveNumber(row.granted),
      carriedForward: toLeaveNumber(row.carriedForward),
      used: toLeaveNumber(row.used),
      pending: toLeaveNumber(row.pending),
      expired: toLeaveNumber(row.expired),
    };
    const available = computeAvailable(amounts);
    const baseAnnualQuota =
      row.leaveType.annualQuota === null ||
      row.leaveType.annualQuota === undefined
        ? null
        : toLeaveNumber(row.leaveType.annualQuota);
    const annualQuota =
      overrideMap.get(`${row.leaveTypeId}|${row.periodYear}`) ??
      baseAnnualQuota;
    const entitlement =
      annualQuota === null
        ? roundLeaveAmount(
            amounts.opening + amounts.granted + amounts.carriedForward,
          )
        : annualQuota;
    const expiring = computeExpiring({
      carriedForward: amounts.carriedForward,
      expired: amounts.expired,
      available,
    });
    return {
      id: row.id,
      leaveTypeId: row.leaveTypeId,
      periodYear: row.periodYear,
      leaveType: {
        id: row.leaveType.id,
        code: row.leaveType.code,
        name: row.leaveType.name,
        unit: row.leaveType.unit === "HOUR" ? "HOUR" : "DAY",
        annualQuota,
        requiresAttachment: row.leaveType.requiresAttachment,
        active: row.leaveType.active,
      },
      entitlement,
      accrued: amounts.granted,
      used: amounts.used,
      pending: amounts.pending,
      carriedForward: amounts.carriedForward,
      expired: amounts.expired,
      expiring,
      available,
      asOf: asOf.toISOString(),
    };
  });
}

export async function listOwnLeaveRequests(
  actor: ActorContext,
  limit = 50,
): Promise<OwnLeaveRequestView[]> {
  if (!can(actor, "hris.leave.read")) return [];
  const context = await getOwnAttendanceContext(actor);
  if (!context) return [];
  const take = Math.min(Math.max(limit, 1), 100);
  const rows = await prisma.leaveRequest.findMany({
    where: { tenantId: actor.tenantId, employeeId: context.employeeId },
    include: {
      leaveType: true,
      workflowInstance: {
        select: {
          status: true,
          currentStep: true,
          actions: {
            orderBy: [{ createdAt: "asc" }, { id: "asc" }],
            select: {
              action: true,
              actorUserId: true,
              comment: true,
              delegatedFromUserId: true,
              createdAt: true,
            },
          },
        },
      },
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take,
  });
  return rows.map((row) => ({
    id: row.id,
    employeeId: row.employeeId,
    leaveTypeId: row.leaveTypeId,
    leaveType: {
      id: row.leaveType.id,
      code: row.leaveType.code,
      name: row.leaveType.name,
      unit: row.leaveType.unit === "HOUR" ? "HOUR" : "DAY",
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
    workflow: row.workflowInstance
      ? {
          status: row.workflowInstance.status,
          currentStep: row.workflowInstance.currentStep,
          actions: row.workflowInstance.actions.map((action) => ({
            action: action.action,
            actorUserId: action.actorUserId,
            comment: action.comment,
            delegatedFromUserId: action.delegatedFromUserId,
            createdAt: action.createdAt.toISOString(),
          })),
        }
      : null,
  }));
}

export async function listOwnLeaveTypeOptions(
  actor: ActorContext,
): Promise<LeaveTypeOption[]> {
  if (!can(actor, "hris.leave.read")) return [];
  const context = await getOwnAttendanceContext(actor);
  if (!context) return [];
  const [employee, rows] = await Promise.all([
    prisma.employee.findFirst({
      where: { id: context.employeeId, tenantId: actor.tenantId },
      select: {
        employment: {
          select: { employmentType: { select: { code: true } } },
        },
      },
    }),
    prisma.leaveType.findMany({
      where: { tenantId: actor.tenantId, active: true },
      select: {
        id: true,
        code: true,
        name: true,
        unit: true,
        accrualMethod: true,
        annualQuota: true,
        requiresAttachment: true,
        expiryPolicy: true,
        eligibleEmploymentTypes: true,
      },
      orderBy: [{ code: "asc" }, { id: "asc" }],
    }),
  ]);
  const employmentTypeCode = employee?.employment?.employmentType?.code ?? null;
  return rows
    .filter((row) =>
      isLeaveEmploymentTypeEligible(
        row.eligibleEmploymentTypes ?? [],
        employmentTypeCode,
      ),
    )
    .map((row) => {
      const policy =
        row.expiryPolicy &&
        typeof row.expiryPolicy === "object" &&
        !Array.isArray(row.expiryPolicy)
          ? (row.expiryPolicy as Record<string, unknown>)
          : null;
      const threshold = policy?.attachmentRequiredOverDays;
      return {
        id: row.id,
        code: row.code,
        name: row.name,
        unit: row.unit === "HOUR" ? "HOUR" : "DAY",
        accrualMethod:
          row.accrualMethod === "ANNUAL_GRANT" ||
          row.accrualMethod === "MONTHLY" ||
          row.accrualMethod === "NONE"
            ? row.accrualMethod
            : "NONE",
        annualQuota:
          row.annualQuota === null || row.annualQuota === undefined
            ? null
            : toLeaveNumber(row.annualQuota),
        requiresAttachment: row.requiresAttachment,
        attachmentRequiredOverDays:
          typeof threshold === "number" &&
          Number.isInteger(threshold) &&
          threshold >= 0
            ? threshold
            : null,
      };
    });
}

export function mapEmployeeLabels(
  employees: EmployeeOption[],
): Map<string, string> {
  return new Map(employees.map((employee) => [employee.id, employee.label]));
}
export type OwnPunchState = {
  openCheckIn: boolean;
  clockInAt: string | null;
  clockOutAt: string | null;
  hasTodayEvents: boolean;
  workDate: string;
  shift: PunchShiftWindow | null;
};

export async function getOwnPunchState(
  actor: ActorContext,
  context: OwnAttendanceContext,
): Promise<OwnPunchState> {
  const now = new Date();
  const db = prisma as unknown as AttendanceDb;
  let workDate = context.today;
  const todaySchedule = await findScheduleForDate(
    db,
    context.employeeId,
    actor.tenantId ?? "",
    utcDateFromDateOnly(context.today),
  );
  let shift = todaySchedule?.shift ?? null;
  if (
    shift?.crossesMidnight &&
    localMinutesOfInstant(now, context.timezone) <= shift.endMinute
  ) {
    const previousDate = addDaysToDateOnly(context.today, -1);
    const previousSchedule = await findScheduleForDate(
      db,
      context.employeeId,
      actor.tenantId ?? "",
      utcDateFromDateOnly(previousDate),
    );
    workDate = previousDate;
    if (previousSchedule) {
      shift = previousSchedule.shift ?? shift;
    }
  }
  const from = localMidnightUtc(
    addDaysToDateOnly(workDate, -1),
    context.timezone,
  );
  const to = localMidnightUtc(addDaysToDateOnly(workDate, 2), context.timezone);
  const events = await prisma.attendanceEvent.findMany({
    where: {
      tenantId: actor.tenantId,
      employeeId: context.employeeId,
      normalizedStatus: "VALID",
      eventType: { in: ["CLOCK_IN", "CLOCK_OUT"] },
      occurredAt: { gte: from, lt: to },
    },
    orderBy: [{ occurredAt: "asc" }, { id: "asc" }],
    select: { eventType: true, occurredAt: true },
  });
  const workDateEvents = events.filter(
    (event) =>
      resolveWorkDateForInstant(event.occurredAt, context.timezone, shift) ===
      workDate,
  );
  const latest = workDateEvents[workDateEvents.length - 1];
  const clockInEvent = workDateEvents.find(
    (event) => event.eventType === "CLOCK_IN",
  );
  const clockOutEvents = workDateEvents.filter(
    (event) => event.eventType === "CLOCK_OUT",
  );
  const clockOutEvent = clockOutEvents[clockOutEvents.length - 1];
  return {
    openCheckIn: latest?.eventType === "CLOCK_IN",
    clockInAt: clockInEvent ? clockInEvent.occurredAt.toISOString() : null,
    clockOutAt: clockOutEvent ? clockOutEvent.occurredAt.toISOString() : null,
    hasTodayEvents: workDateEvents.length > 0,
    workDate,
    shift: shift
      ? {
          startMinute: shift.startMinute,
          endMinute: shift.endMinute,
          crossesMidnight: shift.crossesMidnight,
        }
      : null,
  };
}
export type TenantTimezoneContext = {
  tenantDefault: string;
  companyTimezones: Map<string, string>;
};

export async function getTenantTimezoneContext(
  actor: ActorContext,
): Promise<TenantTimezoneContext> {
  const [tenant, companies] = await Promise.all([
    prisma.tenant.findUnique({
      where: { id: actor.tenantId },
      select: { defaultTimezone: true },
    }),
    prisma.company.findMany({
      where: { tenantId: actor.tenantId },
      select: { id: true, timezone: true },
    }),
  ]);
  const tenantDefault =
    tenant?.defaultTimezone?.trim() || DEFAULT_ATTENDANCE_TIMEZONE;
  const companyTimezones = new Map<string, string>();
  for (const company of companies) {
    companyTimezones.set(company.id, company.timezone?.trim() || tenantDefault);
  }
  return { tenantDefault, companyTimezones };
}

export function resolveCompanyTimezone(
  context: TenantTimezoneContext,
  companyId: string | null | undefined,
): string {
  if (companyId) {
    const timezone = context.companyTimezones.get(companyId);
    if (timezone) return timezone;
  }
  return context.tenantDefault;
}

export async function getEmployeeTimezones(
  actor: ActorContext,
  employeeIds: readonly string[],
): Promise<Map<string, string>> {
  const uniqueIds = [...new Set(employeeIds.filter((id) => id.length > 0))];
  if (uniqueIds.length === 0) return new Map();
  const [timezoneContext, employees] = await Promise.all([
    getTenantTimezoneContext(actor),
    prisma.employee.findMany({
      where: { tenantId: actor.tenantId, id: { in: uniqueIds } },
      select: { id: true, companyId: true },
    }),
  ]);
  return new Map(
    employees.map((employee) => [
      employee.id,
      resolveCompanyTimezone(timezoneContext, employee.companyId),
    ]),
  );
}

/**
 * Resolves display labels for users and employees referenced by an approval
 * detail view. Missing records collapse to an em dash instead of exposing raw
 * ULIDs in the UI.
 */
export async function getApprovalDisplayDirectory(
  actor: ActorContext,
  input: {
    userIds?: readonly (string | null | undefined)[];
    employeeIds?: readonly (string | null | undefined)[];
  },
  tx?: Prisma.TransactionClient,
): Promise<ApprovalDisplayDirectory> {
  const userIds = [
    ...new Set(
      (input.userIds ?? [])
        .filter((id): id is string => typeof id === "string")
        .map((id) => id.trim())
        .filter((id) => id.length > 0),
    ),
  ];
  const employeeIds = [
    ...new Set(
      (input.employeeIds ?? [])
        .filter((id): id is string => typeof id === "string")
        .map((id) => id.trim())
        .filter((id) => id.length > 0),
    ),
  ];
  const db = tx ?? prisma;
  const [users, employees] = await Promise.all([
    userIds.length > 0
      ? db.user.findMany({
          where: { tenantId: actor.tenantId, id: { in: userIds } },
          select: { id: true, name: true, email: true },
        })
      : Promise.resolve([]),
    employeeIds.length > 0
      ? db.employee.findMany({
          where: { tenantId: actor.tenantId, id: { in: employeeIds } },
          select: {
            id: true,
            employeeCode: true,
            person: {
              select: { legalName: true, preferredName: true },
            },
          },
        })
      : Promise.resolve([]),
  ]);
  return buildApprovalDisplayDirectory(users, employees);
}

/**
 * Loads the leave/correction/employment-event entity linked to a workflow
 * instance for an approval view. Visibility follows getWorkflowInstance
 * (requester, assigned or delegated approver, workflow.admin/auditor), so
 * approve-only approver roles can read the request they are assigned to
 * without a module read token.
 */
export async function loadApprovalEntityDetail(
  actor: ActorContext,
  input: { instanceId: string; type: string; entityId: string },
): Promise<{
  leave: LeaveApprovalDetailView | null;
  correction: ReturnType<typeof serializeAttendanceCorrection> | null;
  employmentEvent: EmploymentEventApprovalView | null;
  payrollAdjustment: PayrollAdjustmentApprovalView | null;
  developmentPlan: DevelopmentPlanApprovalView | null;
}> {
  const empty = {
    leave: null,
    correction: null,
    employmentEvent: null,
    payrollAdjustment: null,
    developmentPlan: null,
  };
  let instance: Awaited<ReturnType<typeof getWorkflowInstance>>;
  try {
    instance = await getWorkflowInstance(actor, input.instanceId);
  } catch {
    return empty;
  }
  const now = new Date();
  const assigneeIds = [
    ...new Set(
      instance.tasks
        .map((task) => task.assigneeUserId)
        .filter((id): id is string => typeof id === "string" && id.length > 0),
    ),
  ];
  const delegation =
    assigneeIds.length > 0
      ? await prisma.workflowDelegation.findFirst({
          where: {
            tenantId: actor.tenantId,
            delegateUserId: actor.userId,
            delegatorUserId: { in: assigneeIds },
            active: true,
            startsAt: { lte: now },
            endsAt: { gt: now },
          },
          select: { id: true },
        })
      : null;
  const isParticipant =
    instance.requestedBy === actor.userId ||
    instance.tasks.some((task) => task.assigneeUserId === actor.userId) ||
    delegation !== null;
  const resource = {
    tenantId: actor.tenantId,
    companyId: instance.companyId ?? undefined,
  };
  const hasEntityAccess =
    input.type === "LEAVE_REQUEST"
      ? isParticipant ||
        can(actor, "hris.leave.read", resource) ||
        can(actor, "hris.leave.approve", resource)
      : input.type === "ATTENDANCE_CORRECTION"
        ? isParticipant ||
          can(actor, "hris.attendance.read", resource) ||
          can(actor, "hris.attendance.correction.approve", resource)
        : input.type === "EMPLOYMENT_EVENT"
          ? isParticipant ||
            can(actor, "hris.employee.read", resource) ||
            can(actor, "hris.event.create", resource)
          : input.type === "PAYROLL_ADJUSTMENT"
            ? isParticipant ||
              can(actor, "hris.payroll.adjustment.read", resource)
            : input.type === "DEVELOPMENT_PLAN"
              ? isParticipant ||
                can(actor, "hris.developmentplan.manage", resource)
              : false;
  if (!hasEntityAccess) {
    return empty;
  }
  if (input.type === "LEAVE_REQUEST") {
    const row = await prisma.leaveRequest.findFirst({
      where: { id: input.entityId, tenantId: actor.tenantId },
      include: { leaveType: true },
    });
    if (
      !row ||
      (row.workflowInstanceId !== null &&
        row.workflowInstanceId !== instance.id)
    ) {
      return empty;
    }
    return {
      leave: {
        id: row.id,
        employeeId: row.employeeId,
        leaveTypeId: row.leaveTypeId,
        leaveType: {
          id: row.leaveType.id,
          code: row.leaveType.code,
          name: row.leaveType.name,
          unit: row.leaveType.unit === "HOUR" ? "HOUR" : "DAY",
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
        workflow: {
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
          actions: instance.actions.map((action) => ({
            action: action.action,
            actorUserId: action.actorUserId,
            comment: action.comment,
            delegatedFromUserId: action.delegatedFromUserId,
            createdAt: action.createdAt.toISOString(),
          })),
        },
      },
      correction: null,
      employmentEvent: null,
      payrollAdjustment: null,
      developmentPlan: null,
    };
  }
  if (input.type === "ATTENDANCE_CORRECTION") {
    const row = await prisma.attendanceCorrection.findFirst({
      where: { id: input.entityId, tenantId: actor.tenantId },
    });
    if (
      !row ||
      (row.workflowInstanceId !== null &&
        row.workflowInstanceId !== instance.id)
    ) {
      return empty;
    }
    return {
      leave: null,
      correction: serializeAttendanceCorrection(row),
      employmentEvent: null,
      payrollAdjustment: null,
      developmentPlan: null,
    };
  }
  if (input.type === "EMPLOYMENT_EVENT") {
    const row = await prisma.employmentEvent.findFirst({
      where: { id: input.entityId, tenantId: actor.tenantId },
      include: {
        employee: {
          select: {
            employeeCode: true,
            person: { select: { legalName: true, preferredName: true } },
          },
        },
      },
    });
    if (
      !row ||
      (row.workflowInstanceId !== null &&
        row.workflowInstanceId !== instance.id)
    ) {
      return empty;
    }
    const snapshot =
      row.afterSnapshot &&
      typeof row.afterSnapshot === "object" &&
      !Array.isArray(row.afterSnapshot)
        ? (row.afterSnapshot as Record<string, unknown>)
        : null;
    const request =
      snapshot?.request &&
      typeof snapshot.request === "object" &&
      !Array.isArray(snapshot.request)
        ? (snapshot.request as Record<string, unknown>)
        : null;
    const targetStatus =
      typeof request?.status === "string" ? request.status : null;
    return {
      leave: null,
      correction: null,
      employmentEvent: {
        eventId: row.id,
        employeeId: row.employeeId,
        employeeCode: row.employee?.employeeCode ?? null,
        employeeName:
          row.employee?.person.preferredName?.trim() ||
          row.employee?.person.legalName?.trim() ||
          row.employeeId,
        eventType: row.eventType,
        effectiveDate: formatCalendarDate(row.effectiveDate),
        reason: row.reason,
        status: row.status,
        targetStatus,
        documentId: row.documentId,
        workflowInstanceId: row.workflowInstanceId,
        createdBy: row.createdBy,
        appliedAt: row.appliedAt ? row.appliedAt.toISOString() : null,
        createdAt: row.createdAt.toISOString(),
      },
      payrollAdjustment: null,
      developmentPlan: null,
    };
  }
  if (input.type === "PAYROLL_ADJUSTMENT") {
    const row = await prisma.payrollAdjustment.findFirst({
      where: { id: input.entityId, tenantId: actor.tenantId },
      include: {
        employee: {
          select: {
            employeeCode: true,
            person: { select: { legalName: true, preferredName: true } },
          },
        },
      },
    });
    if (
      !row ||
      (row.workflowInstanceId !== null &&
        row.workflowInstanceId !== instance.id)
    ) {
      return empty;
    }
    return {
      leave: null,
      correction: null,
      employmentEvent: null,
      payrollAdjustment: {
        adjustmentId: row.id,
        employeeId: row.employeeId,
        employeeCode: row.employee?.employeeCode ?? null,
        employeeName:
          row.employee?.person.preferredName?.trim() ||
          row.employee?.person.legalName?.trim() ||
          row.employeeId,
        adjustmentType: row.adjustmentType,
        amount: row.amount.toFixed(2),
        reason: row.reason,
        status: row.status,
        requestedBy: row.requestedBy,
        appliedAt: row.appliedAt ? row.appliedAt.toISOString() : null,
        createdAt: row.createdAt.toISOString(),
      },
      developmentPlan: null,
    };
  }
  if (input.type === "DEVELOPMENT_PLAN") {
    const row = await prisma.developmentPlan.findFirst({
      where: { id: input.entityId, tenantId: actor.tenantId },
      include: {
        employee: {
          select: {
            employeeCode: true,
            person: { select: { legalName: true, preferredName: true } },
          },
        },
        cycle: { select: { name: true } },
      },
    });
    if (
      !row ||
      (row.workflowInstanceId !== null &&
        row.workflowInstanceId !== instance.id)
    ) {
      return empty;
    }
    const rawItems: readonly unknown[] = Array.isArray(row.items)
      ? row.items
      : [];
    const items = rawItems.flatMap((entry) => {
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
        return [];
      }
      const item = entry as Record<string, unknown>;
      return [
        {
          action: typeof item.action === "string" ? item.action : "",
          type: typeof item.type === "string" ? item.type : "",
          targetDate:
            typeof item.targetDate === "string" ? item.targetDate : null,
          successMeasure:
            typeof item.successMeasure === "string" ? item.successMeasure : "",
        },
      ];
    });
    return {
      leave: null,
      correction: null,
      employmentEvent: null,
      payrollAdjustment: null,
      developmentPlan: {
        planId: row.id,
        employeeId: row.employeeId,
        employeeCode: row.employee?.employeeCode ?? null,
        employeeName:
          row.employee?.person.preferredName?.trim() ||
          row.employee?.person.legalName?.trim() ||
          row.employeeId,
        status: row.status,
        cycleName: row.cycle?.name ?? null,
        items,
        approvedAt: row.approvedAt ? row.approvedAt.toISOString() : null,
        createdAt: row.createdAt.toISOString(),
      },
    };
  }
  return empty;
}
