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
import {
  applyReportRowQuery,
  reportDateFilter,
  reportDateRange,
  reportDateTimeRange,
  reportNumberRange,
  reportRangeFilter,
  reportSort,
  reportStringValues,
  reportText,
} from "@/lib/reporting/query";
import type { TableFilterValue, TableQueryState } from "@/lib/table/query";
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
function matchingEnumValues(
  options: readonly string[],
  filter: TableFilterValue | undefined,
): string[] | null {
  if (!filter) return null;
  if (filter.kind === "enum" || filter.kind === "reference") {
    const selected = new Set(filter.values);
    return options.filter((option) => selected.has(option));
  }
  if (filter.kind === "text") {
    const needle = filter.value.trim().toLowerCase();
    if (!needle) return null;
    return options.filter((option) => option.toLowerCase().includes(needle));
  }
  return null;
}

const ATTENDANCE_ROW_COLUMNS = [
  { key: "recordType", type: "enum" as const },
  { key: "employeeCode", type: "code" as const },
  { key: "employeeName", type: "text" as const },
  { key: "workDate", type: "date" as const },
  { key: "dayStatus", type: "enum" as const },
  { key: "clockInAt", type: "datetime" as const },
  { key: "clockOutAt", type: "datetime" as const },
  { key: "workedMinutes", type: "number" as const },
  { key: "lateMinutes", type: "number" as const },
  { key: "workMode", type: "enum" as const },
  { key: "geofenceResult", type: "enum" as const },
  { key: "days", type: "number" as const },
];

const WORK_MODE_VALUES = ["WFO", "WFH", "HYBRID"] as const;
const GEOFENCE_VALUES = ["INSIDE", "OUTSIDE", "NOT_APPLICABLE"] as const;

export async function attendanceRecapReport(
  actor: ActorContext,
  filters: FilterInput = {},
  tx?: DbClient,
  page?: ReportPageRequest,
  tableQuery?: TableQueryState,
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
  const and: Prisma.AttendanceDayWhereInput[] = [];
  if (employeeId) {
    and.push({ employeeId });
  } else {
    const scopeWhere = await employeeScopeWhere(
      actor,
      db as unknown as ScopeDb,
    );
    and.push({ employee: { is: scopeWhere } });
  }
  const typedEmployeeCode = reportText(tableQuery, "employeeCode");
  if (typedEmployeeCode) {
    and.push({
      employee: {
        is: {
          employeeCode: { contains: typedEmployeeCode, mode: "insensitive" },
        },
      },
    });
  }
  const typedEmployeeName = reportText(tableQuery, "employeeName");
  if (typedEmployeeName) {
    and.push({
      employee: {
        is: {
          person: {
            OR: [
              {
                preferredName: {
                  contains: typedEmployeeName,
                  mode: "insensitive",
                },
              },
              {
                legalName: {
                  contains: typedEmployeeName,
                  mode: "insensitive",
                },
              },
            ],
          },
        },
      },
    });
  }
  if (from || to) {
    and.push({
      workDate: {
        ...(from ? { gte: from } : {}),
        ...(to ? { lte: to } : {}),
      },
    });
  }
  const typedWorkDate = reportDateFilter(
    reportDateRange(tableQuery, "workDate"),
  );
  if (typedWorkDate) and.push({ workDate: typedWorkDate });
  const typedClockIn = reportDateFilter(
    reportDateTimeRange(tableQuery, "clockInAt"),
  );
  if (typedClockIn) and.push({ clockInAt: typedClockIn });
  const typedClockOut = reportDateFilter(
    reportDateTimeRange(tableQuery, "clockOutAt"),
  );
  if (typedClockOut) and.push({ clockOutAt: typedClockOut });
  const typedWorked = reportRangeFilter(
    reportNumberRange(tableQuery, "workedMinutes"),
  );
  if (typedWorked) and.push({ workedMinutes: typedWorked });
  const typedLate = reportRangeFilter(
    reportNumberRange(tableQuery, "lateMinutes"),
  );
  if (typedLate) and.push({ lateMinutes: typedLate });
  if (status) and.push({ dayStatus: status });
  const typedDayStatuses = reportStringValues(tableQuery, "dayStatus").filter(
    (value) => (DAY_STATUSES as readonly string[]).includes(value),
  );
  if (typedDayStatuses.length > 0) {
    and.push({
      dayStatus: {
        in: typedDayStatuses as Array<(typeof DAY_STATUSES)[number]>,
      },
    });
  }
  const workModeFilter = tableQuery?.filters.workMode;
  const workModes = matchingEnumValues(WORK_MODE_VALUES, workModeFilter);
  if (workModes) {
    and.push({
      workMode: {
        in: workModes as Array<(typeof WORK_MODE_VALUES)[number]>,
      },
    });
  }
  const geofenceFilter = tableQuery?.filters.geofenceResult;
  const geofenceValues = matchingEnumValues(GEOFENCE_VALUES, geofenceFilter);
  if (geofenceValues) {
    and.push({
      geofenceResult: {
        in: geofenceValues as Array<(typeof GEOFENCE_VALUES)[number]>,
      },
    });
  }
  const where: Prisma.AttendanceDayWhereInput = {
    tenantId: actor.tenantId,
    AND: and,
  };

  const recordFilter = tableQuery?.filters.recordType;
  const recordMatches = (value: string): boolean => {
    if (!recordFilter) return true;
    if (recordFilter.kind === "enum" || recordFilter.kind === "reference") {
      return recordFilter.values.includes(value);
    }
    if (recordFilter.kind === "text") {
      const needle = recordFilter.value.trim().toLowerCase();
      return needle.length === 0 || value.toLowerCase().includes(needle);
    }
    return true;
  };
  const daysRange = reportNumberRange(tableQuery, "days");
  const dailyDaysAllowed =
    !daysRange ||
    ((daysRange.min === undefined || 1 >= daysRange.min) &&
      (daysRange.max === undefined || 1 <= daysRange.max));
  const includeDaysRequested = recordMatches("DAY");
  const includeSummaries = recordMatches("SUMMARY");
  const fetchDays = includeDaysRequested && dailyDaysAllowed;
  const sort = reportSort(tableQuery);
  const hasSort = sort !== null;
  const summaryFilterEntries = Object.entries(tableQuery?.filters ?? {}).filter(
    ([key]) => key !== "employeeCode" && key !== "employeeName",
  );
  const summaryEvaluationQuery: TableQueryState | undefined = tableQuery
    ? { filters: Object.fromEntries(summaryFilterEntries), sort: null }
    : undefined;

  const summaryGroups = includeSummaries
    ? await db.attendanceDay.groupBy({
        by: ["employeeId"],
        where,
        _count: { _all: true },
        _sum: { workedMinutes: true, lateMinutes: true },
      })
    : [];
  const summaries = summaryGroups
    .map((group) => ({
      employeeId: group.employeeId,
      days: group._count._all,
      workedMinutes: group._sum.workedMinutes ?? 0,
      lateMinutes: group._sum.lateMinutes ?? 0,
    }))
    .sort((left, right) => left.employeeId.localeCompare(right.employeeId));
  const summaryEvaluationRows = summaries.map((summary) => ({
    recordType: "SUMMARY",
    employeeId: summary.employeeId,
    employeeCode: "",
    employeeName: "",
    workDate: null,
    dayStatus: "SUMMARY",
    clockInAt: null,
    clockOutAt: null,
    workedMinutes: summary.workedMinutes,
    lateMinutes: summary.lateMinutes,
    workMode: null,
    geofenceResult: null,
    days: summary.days,
  }));
  const filteredSummaryRows = applyReportRowQuery(
    summaryEvaluationRows,
    summaryEvaluationQuery,
    ATTENDANCE_ROW_COLUMNS,
  );
  const matchingSummaryIds = new Set(
    filteredSummaryRows.map((row) => row.employeeId),
  );
  const matchingSummaries = summaries.filter((summary) =>
    matchingSummaryIds.has(summary.employeeId),
  );
  const totalDays = fetchDays
    ? includeSummaries
      ? summaries.reduce((sum, item) => sum + item.days, 0)
      : await db.attendanceDay.count({ where })
    : 0;
  const totalRows = totalDays + matchingSummaries.length;

  const daySelect = {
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
  } satisfies Prisma.AttendanceDaySelect;
  type DayRow = Prisma.AttendanceDayGetPayload<{ select: typeof daySelect }>;
  const dayRowsToOutput = (days: DayRow[]) =>
    days.map((day) => ({
      recordType: "DAY",
      employeeId: day.employeeId,
      employeeCode: day.employee.employeeCode,
      employeeName:
        day.employee.person.preferredName ?? day.employee.person.legalName,
      workDate: day.workDate.toISOString().slice(0, 10),
      dayStatus: day.dayStatus,
      clockInAt: day.clockInAt ? day.clockInAt.toISOString() : null,
      clockOutAt: day.clockOutAt ? day.clockOutAt.toISOString() : null,
      workedMinutes: day.workedMinutes,
      lateMinutes: day.lateMinutes,
      workMode: day.workMode,
      geofenceResult: day.geofenceResult,
      days: 1,
    }));
  const loadSummaryEmployeeMap = async (
    list: readonly { employeeId: string }[],
  ): Promise<Map<string, { employeeCode: string; employeeName: string }>> => {
    const ids = [...new Set(list.map((item) => item.employeeId))];
    if (ids.length === 0) return new Map();
    const employees = await db.employee.findMany({
      where: { tenantId: actor.tenantId, id: { in: ids } },
      select: {
        id: true,
        employeeCode: true,
        person: { select: { legalName: true, preferredName: true } },
      },
    });
    return new Map(
      employees.map((employee) => [
        employee.id,
        {
          employeeCode: employee.employeeCode,
          employeeName:
            employee.person.preferredName ?? employee.person.legalName,
        },
      ]),
    );
  };
  const summaryRowsToOutput = (
    list: readonly {
      employeeId: string;
      days: number;
      workedMinutes: number;
      lateMinutes: number;
    }[],
    employeeMap: Map<string, { employeeCode: string; employeeName: string }>,
  ) =>
    list.map((summary) => {
      const employee = employeeMap.get(summary.employeeId);
      return {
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
      };
    });

  if (hasSort && tableQuery) {
    const allDays = fetchDays
      ? await db.attendanceDay.findMany({
          where,
          select: daySelect,
          orderBy: [{ workDate: "asc" }, { employeeId: "asc" }, { id: "asc" }],
        })
      : [];
    const summaryEmployeeMap = await loadSummaryEmployeeMap(matchingSummaries);
    const combined = [
      ...dayRowsToOutput(allDays),
      ...summaryRowsToOutput(matchingSummaries, summaryEmployeeMap),
    ];
    const filtered = applyReportRowQuery(
      combined,
      tableQuery,
      ATTENDANCE_ROW_COLUMNS,
    );
    const offset = page?.offset ?? 0;
    const limit = page?.limit ?? filtered.length;
    const paged = page ? filtered.slice(offset, offset + limit) : filtered;
    return {
      rows: paged,
      total: filtered.length,
      asOf: new Date().toISOString(),
    };
  }

  let dailySkip = 0;
  let dailyTake: number | undefined;
  let summaryOffset = 0;
  let summaryTake: number | undefined;
  if (page) {
    if (!fetchDays) {
      dailyTake = 0;
      summaryOffset = page.offset;
      summaryTake = page.limit;
    } else if (page.offset < totalDays) {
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
    !fetchDays || dailyTake === 0
      ? []
      : await db.attendanceDay.findMany({
          where,
          select: daySelect,
          orderBy: [{ workDate: "asc" }, { employeeId: "asc" }, { id: "asc" }],
          ...(page && dailyTake !== undefined
            ? { skip: dailySkip, take: dailyTake }
            : {}),
        });
  const summarySlice = page
    ? matchingSummaries.slice(
        summaryOffset,
        summaryOffset + (summaryTake ?? page.limit),
      )
    : matchingSummaries;
  const summaryEmployeeMap = await loadSummaryEmployeeMap(summarySlice);
  const rows = [
    ...dayRowsToOutput(days),
    ...summaryRowsToOutput(summarySlice, summaryEmployeeMap),
  ];
  return {
    rows,
    total: page ? totalRows : rows.length,
    asOf: new Date().toISOString(),
  };
}

export async function leaveBalancesReport(
  actor: ActorContext,
  filters: FilterInput = {},
  tx?: DbClient,
  page?: ReportPageRequest,
  tableQuery?: TableQueryState,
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
  const yearRange = reportNumberRange(tableQuery, "periodYear");
  const numericRanges = {
    opening: reportNumberRange(tableQuery, "opening"),
    granted: reportNumberRange(tableQuery, "granted"),
    carriedForward: reportNumberRange(tableQuery, "carriedForward"),
    used: reportNumberRange(tableQuery, "used"),
    pending: reportNumberRange(tableQuery, "pending"),
    expired: reportNumberRange(tableQuery, "expired"),
  };
  const sort = reportSort(tableQuery);
  const result = await listLeaveBalances(
    actor,
    {
      employeeId,
      leaveTypeId,
      periodYear,
      leaveTypeCode: reportText(tableQuery, "leaveTypeCode"),
      leaveTypeName: reportText(tableQuery, "leaveTypeName"),
      periodYearMin: yearRange?.min,
      periodYearMax: yearRange?.max,
      numericRanges,
      availableRange: reportNumberRange(tableQuery, "available"),
      sort: sort
        ? {
            key: sort.key as
              | "leaveTypeCode"
              | "leaveTypeName"
              | "periodYear"
              | "opening"
              | "granted"
              | "carriedForward"
              | "used"
              | "pending"
              | "expired"
              | "available",
            direction: sort.direction,
          }
        : undefined,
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
  tableQuery?: TableQueryState,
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
  const extra: Prisma.LeaveRequestWhereInput[] = [];
  const employeeCodeFilter = reportText(tableQuery, "employeeCode");
  if (employeeCodeFilter) {
    extra.push({
      employee: {
        is: {
          employeeCode: { contains: employeeCodeFilter, mode: "insensitive" },
        },
      },
    });
  }
  const employeeNameFilter = reportText(tableQuery, "employeeName");
  if (employeeNameFilter) {
    extra.push({
      employee: {
        is: {
          person: {
            OR: [
              {
                preferredName: {
                  contains: employeeNameFilter,
                  mode: "insensitive",
                },
              },
              {
                legalName: {
                  contains: employeeNameFilter,
                  mode: "insensitive",
                },
              },
            ],
          },
        },
      },
    });
  }
  const leaveTypeCodeFilter = reportText(tableQuery, "leaveTypeCode");
  if (leaveTypeCodeFilter) {
    extra.push({
      leaveType: {
        is: {
          code: { contains: leaveTypeCodeFilter, mode: "insensitive" },
        },
      },
    });
  }
  const leaveTypeNameFilter = reportText(tableQuery, "leaveTypeName");
  if (leaveTypeNameFilter) {
    extra.push({
      leaveType: {
        is: {
          name: { contains: leaveTypeNameFilter, mode: "insensitive" },
        },
      },
    });
  }
  const startDateFilter = reportDateFilter(
    reportDateRange(tableQuery, "startDate"),
  );
  if (startDateFilter) extra.push({ startDate: startDateFilter });
  const endDateFilter = reportDateFilter(
    reportDateRange(tableQuery, "endDate"),
  );
  if (endDateFilter) extra.push({ endDate: endDateFilter });
  const daysRange = reportRangeFilter(
    reportNumberRange(tableQuery, "daysRequested"),
  );
  if (daysRange) extra.push({ daysRequested: daysRange });
  const tableStatuses = reportStringValues(tableQuery, "status").filter(
    (value) => (LEAVE_REQUEST_STATUSES as readonly string[]).includes(value),
  );
  if (tableStatuses.length > 0) {
    extra.push({
      status: {
        in: tableStatuses as Array<(typeof LEAVE_REQUEST_STATUSES)[number]>,
      },
    });
  }
  const decidedRange = reportDateFilter(
    reportDateTimeRange(tableQuery, "decidedAt"),
  );
  if (decidedRange) extra.push({ decidedAt: decidedRange });
  const createdRange = reportDateFilter(
    reportDateTimeRange(tableQuery, "createdAt"),
  );
  if (createdRange) extra.push({ createdAt: createdRange });
  if (extra.length > 0) {
    const existing = Array.isArray(where.AND)
      ? where.AND
      : where.AND
        ? [where.AND]
        : [];
    where.AND = [...existing, ...extra];
  }
  const sort = reportSort(tableQuery);
  const direction = sort?.direction === "asc" ? "asc" : "desc";
  let orderBy: Prisma.LeaveRequestOrderByWithRelationInput[] = [
    { createdAt: "desc" },
    { id: "desc" },
  ];
  if (sort) {
    let primary: Prisma.LeaveRequestOrderByWithRelationInput | null = null;
    switch (sort.key) {
      case "employeeCode":
        primary = { employee: { employeeCode: direction } };
        break;
      case "employeeName":
        primary = { employee: { person: { legalName: direction } } };
        break;
      case "leaveTypeCode":
        primary = { leaveType: { code: direction } };
        break;
      case "leaveTypeName":
        primary = { leaveType: { name: direction } };
        break;
      case "startDate":
        primary = { startDate: direction };
        break;
      case "endDate":
        primary = { endDate: direction };
        break;
      case "daysRequested":
        primary = { daysRequested: direction };
        break;
      case "status":
        primary = { status: direction };
        break;
      case "decidedAt":
        primary = { decidedAt: direction };
        break;
      case "createdAt":
        primary = { createdAt: direction };
        break;
      default:
        primary = null;
    }
    if (primary) orderBy = [primary, { id: direction }];
  }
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
      orderBy,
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
