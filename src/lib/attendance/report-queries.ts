import type { Prisma } from "@/generated/prisma/client";
import type { ActorContext } from "@/lib/identity/actor-core";
import { requirePermission } from "@/lib/identity/authorize";
import {
  assertEmployeeInScope,
  employeeScopeWhere,
  type ScopeDb,
} from "@/lib/identity/scope";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError } from "@/lib/platform/errors";
import { listLeaveBalances } from "@/lib/attendance/leave-balances";
import {
  formatCalendarDate,
  parseCalendarDate,
} from "@/lib/attendance/leave-request-policy";
import { roundLeaveAmount, toLeaveNumber } from "@/lib/attendance/leave-calc";
import type { ReportPageRequest } from "@/lib/reporting/pagination";
type DbClient = Prisma.TransactionClient;
type FilterInput = Record<string, unknown>;
const DAY_STATUSES = [
  "PRESENT",
  "LATE",
  "ABSENT",
  "LEAVE",
  "HOLIDAY",
  "EXCEPTION",
  "PENDING",
] as const;
function filterString(
  filters: FilterInput,
  ...keys: string[]
): string | undefined {
  for (const key of keys) {
    const value = filters[key];
    if (value === undefined || value === null) continue;
    if (typeof value === "string") {
      const trimmed = value.trim();
      if (trimmed.length > 0) return trimmed;
    } else if (typeof value === "number" || typeof value === "boolean") {
      return String(value);
    }
  }
  return undefined;
}
function filterInteger(
  filters: FilterInput,
  ...keys: string[]
): number | undefined {
  const raw = filterString(filters, ...keys);
  if (raw === undefined) return undefined;
  if (!/^-?\d+$/.test(raw)) {
    throw domainError("VALIDATION_FAILED", { [keys[0]]: "invalid_integer" });
  }
  const parsed = Number(raw);
  if (!Number.isSafeInteger(parsed)) {
    throw domainError("VALIDATION_FAILED", { [keys[0]]: "invalid_integer" });
  }
  return parsed;
}
function parseDateOnly(value: string, field: string): Date {
  const trimmed = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    throw domainError("VALIDATION_FAILED", { [field]: "invalid_date" });
  }
  const parsed = new Date(`${trimmed}T00:00:00.000Z`);
  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.toISOString().slice(0, 10) !== trimmed
  ) {
    throw domainError("VALIDATION_FAILED", { [field]: "invalid_date" });
  }
  return parsed;
}
async function assertLeaveTypeFilter(
  db: DbClient,
  actor: ActorContext,
  leaveTypeId: string,
): Promise<void> {
  const leaveType = await db.leaveType.findUnique({
    where: { id: leaveTypeId },
    select: { tenantId: true },
  });
  if (leaveType && leaveType.tenantId !== actor.tenantId) {
    throw domainError("TENANT_SCOPE_VIOLATION");
  }
}
async function assertEmployeeFilter(
  db: DbClient,
  actor: ActorContext,
  employeeId: string,
): Promise<void> {
  const employee = await db.employee.findUnique({
    where: { id: employeeId },
    select: { id: true, tenantId: true },
  });
  if (!employee) throw domainError("NOT_FOUND");
  if (employee.tenantId !== actor.tenantId) {
    throw domainError("TENANT_SCOPE_VIOLATION");
  }
  await assertEmployeeInScope(actor, employeeId, db as unknown as ScopeDb);
}
export async function attendanceRecapReport(
  actor: ActorContext,
  filters: FilterInput = {},
  tx?: DbClient,
  page?: ReportPageRequest,
): Promise<{
  rows: Array<Record<string, unknown>>;
  total: number;
  asOf: string;
}> {
  requirePermission(actor, "hris.attendance.read", {
    tenantId: actor?.tenantId ?? undefined,
  });
  if (!actor.tenantId) throw domainError("UNAUTHORIZED");
  const db = tx ?? getPlatformPrisma();
  const employeeId = filterString(filters, "employeeId", "employee");
  if (employeeId) await assertEmployeeFilter(db, actor, employeeId);
  const statusRaw = filterString(filters, "status");
  let status: (typeof DAY_STATUSES)[number] | undefined;
  if (statusRaw) {
    if (!(DAY_STATUSES as readonly string[]).includes(statusRaw)) {
      throw domainError("VALIDATION_FAILED", { status: "invalid_status" });
    }
    status = statusRaw as (typeof DAY_STATUSES)[number];
  }
  const fromRaw = filterString(filters, "from", "startDate", "dateFrom");
  const toRaw = filterString(filters, "to", "endDate", "dateTo");
  const from = fromRaw ? parseDateOnly(fromRaw, "from") : undefined;
  const to = toRaw ? parseDateOnly(toRaw, "to") : undefined;
  if (from && to && from.getTime() > to.getTime()) {
    throw domainError("VALIDATION_FAILED", { to: "must_be_on_or_after_from" });
  }
  const where: Prisma.AttendanceDayWhereInput = {
    tenantId: actor.tenantId,
  };
  if (employeeId) where.employeeId = employeeId;
  else {
    const scopeWhere = await employeeScopeWhere(
      actor,
      db as unknown as ScopeDb,
    );
    where.employee = { is: scopeWhere };
  }
  if (from || to) {
    where.workDate = {
      ...(from ? { gte: from } : {}),
      ...(to ? { lte: to } : {}),
    };
  }
  if (status) where.dayStatus = status;

  const summaryGroups = await db.attendanceDay.groupBy({
    by: ["employeeId"],
    where,
    _count: { _all: true },
    _sum: { workedMinutes: true, lateMinutes: true },
  });
  const summaries = summaryGroups
    .map((group) => ({
      employeeId: group.employeeId,
      days: group._count._all,
      workedMinutes: group._sum.workedMinutes ?? 0,
      lateMinutes: group._sum.lateMinutes ?? 0,
    }))
    .sort((left, right) => left.employeeId.localeCompare(right.employeeId));
  const totalDays = summaries.reduce((sum, item) => sum + item.days, 0);
  const total = totalDays + summaries.length;

  let dailySkip = 0;
  let dailyTake: number | undefined;
  let summaryOffset = 0;
  let summaryTake: number | undefined;
  if (page) {
    if (page.offset < totalDays) {
      dailySkip = page.offset;
      dailyTake = Math.min(page.limit, totalDays - page.offset);
      const remaining = page.limit - dailyTake;
      summaryOffset = 0;
      summaryTake = remaining;
    } else {
      dailySkip = 0;
      dailyTake = 0;
      summaryOffset = page.offset - totalDays;
      summaryTake = page.limit;
    }
  }
  const days =
    dailyTake === 0
      ? []
      : await db.attendanceDay.findMany({
          where,
          select: {
            id: true,
            employeeId: true,
            workDate: true,
            dayStatus: true,
            clockInAt: true,
            clockOutAt: true,
            workedMinutes: true,
            lateMinutes: true,
            workMode: true,
            geofenceResult: true,
            employee: {
              select: {
                employeeCode: true,
                person: { select: { legalName: true, preferredName: true } },
              },
            },
          },
          orderBy: [{ workDate: "asc" }, { employeeId: "asc" }, { id: "asc" }],
          ...(page && dailyTake !== undefined
            ? { skip: dailySkip, take: dailyTake }
            : {}),
        });
  const summarySlice = page
    ? summaries.slice(
        summaryOffset,
        summaryOffset + (summaryTake ?? page.limit),
      )
    : summaries;
  const summaryEmployeeIds = summarySlice.map((item) => item.employeeId);
  const summaryEmployees =
    summaryEmployeeIds.length > 0
      ? await db.employee.findMany({
          where: {
            tenantId: actor.tenantId,
            id: { in: summaryEmployeeIds },
          },
          select: {
            id: true,
            employeeCode: true,
            person: { select: { legalName: true, preferredName: true } },
          },
        })
      : [];
  const summaryEmployeeMap = new Map(
    summaryEmployees.map((employee) => [
      employee.id,
      {
        employeeCode: employee.employeeCode,
        employeeName:
          employee.person.preferredName ?? employee.person.legalName,
      },
    ]),
  );
  const rows: Array<Record<string, unknown>> = [];
  for (const day of days) {
    const employeeName =
      day.employee.person.preferredName ?? day.employee.person.legalName;
    rows.push({
      recordType: "DAY",
      employeeId: day.employeeId,
      employeeCode: day.employee.employeeCode,
      employeeName,
      workDate: day.workDate.toISOString().slice(0, 10),
      dayStatus: day.dayStatus,
      clockInAt: day.clockInAt ? day.clockInAt.toISOString() : null,
      clockOutAt: day.clockOutAt ? day.clockOutAt.toISOString() : null,
      workedMinutes: day.workedMinutes,
      lateMinutes: day.lateMinutes,
      workMode: day.workMode,
      geofenceResult: day.geofenceResult,
      days: 1,
    });
  }
  for (const summary of summarySlice) {
    const employee = summaryEmployeeMap.get(summary.employeeId);
    rows.push({
      recordType: "SUMMARY",
      employeeId: summary.employeeId,
      employeeCode: employee?.employeeCode ?? null,
      employeeName: employee?.employeeName ?? null,
      workDate: null,
      dayStatus: "SUMMARY",
      clockInAt: null,
      clockOutAt: null,
      workedMinutes: summary.workedMinutes,
      lateMinutes: summary.lateMinutes,
      workMode: null,
      geofenceResult: null,
      days: summary.days,
    });
  }
  return {
    rows,
    total: page ? total : rows.length,
    asOf: new Date().toISOString(),
  };
}

export async function leaveBalancesReport(
  actor: ActorContext,
  filters: FilterInput = {},
  tx?: DbClient,
  page?: ReportPageRequest,
): Promise<{
  rows: Array<Record<string, unknown>>;
  total: number;
  asOf: string;
}> {
  requirePermission(actor, "hris.leave.read", {
    tenantId: actor?.tenantId ?? undefined,
  });
  const employeeId = filterString(filters, "employeeId", "employee");
  const leaveTypeId = filterString(filters, "leaveTypeId", "type");
  const db = tx ?? getPlatformPrisma();
  if (leaveTypeId) await assertLeaveTypeFilter(db, actor, leaveTypeId);
  const periodYear = filterInteger(filters, "periodYear", "year");
  if (periodYear !== undefined && (periodYear < 1900 || periodYear > 2200)) {
    throw domainError("VALIDATION_FAILED", { year: "invalid_year" });
  }
  const result = await listLeaveBalances(
    actor,
    {
      employeeId,
      leaveTypeId,
      periodYear,
      ...(page ? { limit: page.limit, offset: page.offset } : {}),
    },
    tx,
  );
  const rows = result.data.map((balance) => ({
    employeeId: balance.employeeId,
    leaveTypeId: balance.leaveTypeId,
    leaveTypeCode: balance.leaveType.code,
    leaveTypeName: balance.leaveType.name,
    periodYear: balance.periodYear,
    opening: balance.opening,
    granted: balance.granted,
    carriedForward: balance.carriedForward,
    used: balance.used,
    pending: balance.pending,
    expired: balance.expired,
    available: balance.available,
  }));
  return {
    rows,
    total: page ? result.total : rows.length,
    asOf: result.asOf,
  };
}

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

export async function leaveRecapReport(
  actor: ActorContext,
  filters: FilterInput = {},
  tx?: DbClient,
  page?: ReportPageRequest,
): Promise<{
  rows: Array<Record<string, unknown>>;
  total: number;
  asOf: string;
}> {
  requirePermission(actor, "hris.leave.read", {
    tenantId: actor?.tenantId ?? undefined,
  });
  if (!actor.tenantId) throw domainError("UNAUTHORIZED");
  const db = tx ?? getPlatformPrisma();
  const employeeId = filterString(filters, "employeeId", "employee");
  const leaveTypeId = filterString(filters, "leaveTypeId", "type");
  if (leaveTypeId) await assertLeaveTypeFilter(db, actor, leaveTypeId);
  const statusRaw = filterString(filters, "status");
  let status: (typeof LEAVE_REQUEST_STATUSES)[number] | undefined;
  if (statusRaw) {
    if (!(LEAVE_REQUEST_STATUSES as readonly string[]).includes(statusRaw)) {
      throw domainError("VALIDATION_FAILED", { status: "invalid_status" });
    }
    status = statusRaw as (typeof LEAVE_REQUEST_STATUSES)[number];
  }
  let from = filterString(filters, "from", "startDate", "dateFrom");
  let to = filterString(filters, "to", "endDate", "dateTo");
  const year = filterInteger(filters, "year");
  if (year !== undefined) {
    if (year < 1900 || year > 2200) {
      throw domainError("VALIDATION_FAILED", { year: "invalid_year" });
    }
    if (!from) from = `${year}-01-01`;
    if (!to) to = `${year}-12-31`;
  }
  const fromDate = from ? parseCalendarDate(from) : null;
  if (from && !fromDate) {
    throw domainError("VALIDATION_FAILED", { from: "invalid_date" });
  }
  const toDate = to ? parseCalendarDate(to) : null;
  if (to && !toDate) {
    throw domainError("VALIDATION_FAILED", { to: "invalid_date" });
  }
  if (fromDate && toDate && fromDate.getTime() > toDate.getTime()) {
    throw domainError("VALIDATION_FAILED", {
      to: "must_be_on_or_after_from",
    });
  }
  const where: Prisma.LeaveRequestWhereInput = { tenantId: actor.tenantId };
  if (employeeId) {
    await assertEmployeeFilter(db, actor, employeeId);
    where.employeeId = employeeId;
  } else {
    const scopeWhere = await employeeScopeWhere(
      actor,
      db as unknown as ScopeDb,
    );
    where.OR = [
      { employee: { is: scopeWhere } },
      { requestedBy: actor.userId },
    ];
  }
  if (leaveTypeId) where.leaveTypeId = leaveTypeId;
  if (status) where.status = status;
  if (fromDate) where.endDate = { gte: fromDate };
  if (toDate) where.startDate = { lte: toDate };
  const [total, requests] = await Promise.all([
    db.leaveRequest.count({ where }),
    db.leaveRequest.findMany({
      where,
      select: {
        id: true,
        employeeId: true,
        leaveTypeId: true,
        startDate: true,
        endDate: true,
        daysRequested: true,
        status: true,
        decidedAt: true,
        createdAt: true,
        leaveType: { select: { code: true, name: true } },
        employee: {
          select: {
            employeeCode: true,
            person: { select: { legalName: true, preferredName: true } },
          },
        },
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      ...(page ? { skip: page.offset, take: page.limit } : {}),
    }),
  ]);
  const rows = requests.map((row) => ({
    requestId: row.id,
    employeeId: row.employeeId,
    employeeCode: row.employee.employeeCode,
    employeeName:
      row.employee.person.preferredName ?? row.employee.person.legalName,
    leaveTypeId: row.leaveTypeId,
    leaveTypeCode: row.leaveType.code,
    leaveTypeName: row.leaveType.name,
    startDate: formatCalendarDate(row.startDate),
    endDate: formatCalendarDate(row.endDate),
    daysRequested: roundLeaveAmount(toLeaveNumber(row.daysRequested)),
    status: row.status,
    decidedAt: row.decidedAt ? row.decidedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  }));
  return {
    rows,
    total: page ? total : rows.length,
    asOf: new Date().toISOString(),
  };
}
