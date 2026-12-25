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
import { listLeaveRequests } from "@/lib/attendance/leave-requests";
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
  const scopeWhere = await employeeScopeWhere(actor, db as unknown as ScopeDb);
  const where: Prisma.AttendanceDayWhereInput = {
    tenantId: actor.tenantId,
  };
  if (employeeId) where.employeeId = employeeId;
  else where.employee = { is: scopeWhere };
  if (from || to) {
    where.workDate = {
      ...(from ? { gte: from } : {}),
      ...(to ? { lte: to } : {}),
    };
  }
  if (status) where.dayStatus = status;
  const days = await db.attendanceDay.findMany({
    where,
    include: {
      employee: {
        select: {
          employeeCode: true,
          person: { select: { legalName: true, preferredName: true } },
        },
      },
    },
    orderBy: [{ workDate: "asc" }, { employeeId: "asc" }, { id: "asc" }],
  });
  const rows: Array<Record<string, unknown>> = [];
  const summaries = new Map<
    string,
    {
      employeeId: string;
      employeeCode: string;
      employeeName: string | null;
      days: number;
      workedMinutes: number;
      lateMinutes: number;
    }
  >();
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
    const summary = summaries.get(day.employeeId);
    if (summary) {
      summary.days += 1;
      summary.workedMinutes += day.workedMinutes;
      summary.lateMinutes += day.lateMinutes;
    } else {
      summaries.set(day.employeeId, {
        employeeId: day.employeeId,
        employeeCode: day.employee.employeeCode,
        employeeName,
        days: 1,
        workedMinutes: day.workedMinutes,
        lateMinutes: day.lateMinutes,
      });
    }
  }
  for (const summary of summaries.values()) {
    rows.push({
      recordType: "SUMMARY",
      employeeId: summary.employeeId,
      employeeCode: summary.employeeCode,
      employeeName: summary.employeeName,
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
  return { rows, total: rows.length, asOf: new Date().toISOString() };
}
export async function leaveBalancesReport(
  actor: ActorContext,
  filters: FilterInput = {},
  tx?: DbClient,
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
    { employeeId, leaveTypeId, periodYear },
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
  return { rows, total: rows.length, asOf: result.asOf };
}
export async function leaveRecapReport(
  actor: ActorContext,
  filters: FilterInput = {},
  tx?: DbClient,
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
  const status = filterString(filters, "status");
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
  const collected: Array<Record<string, unknown>> = [];
  let cursor: string | undefined;
  for (let page = 0; page < 10; page += 1) {
    const result = await listLeaveRequests(
      actor,
      {
        employeeId,
        leaveTypeId,
        status,
        from,
        to,
        limit: 200,
        cursor,
      },
      tx,
    );
    collected.push(...(result.data as Array<Record<string, unknown>>));
    if (!result.nextCursor) break;
    cursor = result.nextCursor;
  }
  const employeeIds = [
    ...new Set(
      collected
        .map((row) => row.employeeId)
        .filter((id): id is string => typeof id === "string"),
    ),
  ];
  const employeeMap = new Map<
    string,
    { employeeCode: string; employeeName: string | null }
  >();
  if (employeeIds.length > 0) {
    const employees = await db.employee.findMany({
      where: { tenantId: actor.tenantId, id: { in: employeeIds } },
      select: {
        id: true,
        employeeCode: true,
        person: { select: { legalName: true, preferredName: true } },
      },
    });
    for (const employee of employees) {
      employeeMap.set(employee.id, {
        employeeCode: employee.employeeCode,
        employeeName:
          employee.person.preferredName ?? employee.person.legalName,
      });
    }
  }
  const rows = collected.map((row) => {
    const leaveType = row.leaveType as
      { code?: string; name?: string } | undefined;
    const id = String(row.id);
    const empId = String(row.employeeId);
    const info = employeeMap.get(empId);
    return {
      requestId: id,
      employeeId: empId,
      employeeCode: info?.employeeCode ?? null,
      employeeName: info?.employeeName ?? null,
      leaveTypeId: row.leaveTypeId,
      leaveTypeCode: leaveType?.code ?? null,
      leaveTypeName: leaveType?.name ?? null,
      startDate: row.startDate,
      endDate: row.endDate,
      daysRequested: row.daysRequested,
      status: row.status,
      decidedAt: row.decidedAt ?? null,
      createdAt: row.createdAt ?? null,
    };
  });
  return { rows, total: rows.length, asOf: new Date().toISOString() };
}
