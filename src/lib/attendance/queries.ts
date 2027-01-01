import type {
  AttendanceDayStatus,
  AttendanceExceptionStatus,
  AttendanceExceptionType,
  AttendanceEventType,
  CorrectionStatus,
  CorrectionType,
  Prisma,
} from "@/generated/prisma/client";
import type { ActorContext } from "@/lib/identity/actor-core";
import { assertTenant, requirePermission } from "@/lib/identity/authorize";
import {
  assertEmployeeInScope,
  employeeScopeWhere,
} from "@/lib/identity/scope";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError } from "@/lib/platform/errors";
import {
  attendanceError,
  parseDateOnly,
  requireActorIdentity,
} from "./schemas";
import {
  assertEmployeeAccessible,
  findPunchSite,
  resolveAttendanceTimezone,
  type AttendanceEmployee,
} from "./context";
import {
  serializeAttendanceCorrection,
  serializeAttendanceDay,
  serializeAttendanceEvent,
  serializeAttendanceException,
  serializeSchedule,
  serializeShift,
  serializeSite,
  type AttendanceCorrectionView,
  type AttendanceDayView,
  type AttendanceEventView,
  type AttendanceExceptionView,
  type ScheduleView,
  type ShiftView,
  type SiteView,
} from "./serialize";
import {
  DEFAULT_ATTENDANCE_TIMEZONE,
  addDaysToDateOnly,
  dateOnlyStringFromUtcDate,
  daysBetweenDateOnly,
  localDateString,
  localMidnightUtc,
  parseDateOnlyString,
} from "./time";

function readDb(tx?: Prisma.TransactionClient): Prisma.TransactionClient {
  return tx ?? (getPlatformPrisma() as unknown as Prisma.TransactionClient);
}

const ATTENDANCE_DAY_STATUSES = [
  "PRESENT",
  "LATE",
  "ABSENT",
  "LEAVE",
  "HOLIDAY",
  "EXCEPTION",
  "PENDING",
] as const;
const CORRECTION_STATUSES = [
  "PENDING",
  "APPROVED",
  "REJECTED",
  "RETURNED",
  "CANCELLED",
] as const;
const CORRECTION_TYPES = ["MISSING_IN", "MISSING_OUT", "WRONG_TIME"] as const;
const EXCEPTION_STATUSES = [
  "OPEN",
  "PENDING",
  "APPROVED",
  "REJECTED",
  "CANCELLED",
] as const;
const EXCEPTION_TYPES = ["MISSING_IN", "MISSING_OUT"] as const;

type TableSortDirection = "asc" | "desc";

function parseAttendanceSort(
  raw: string | undefined,
  allowed: readonly string[],
  field = "sort",
): { key: string; direction: TableSortDirection } | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  const separator = trimmed.lastIndexOf(":");
  const key = separator > 0 ? trimmed.slice(0, separator).trim() : "";
  const direction = separator > 0 ? trimmed.slice(separator + 1).trim() : "";
  if (
    !key ||
    !allowed.includes(key) ||
    (direction !== "asc" && direction !== "desc")
  ) {
    throw domainError("VALIDATION_FAILED", { [field]: "not_allowed" });
  }
  return { key, direction };
}

function normalizeEnumFilter<T extends string>(
  values: readonly string[] | undefined,
  allowed: readonly T[],
  field: string,
): T[] {
  if (!values || values.length === 0) return [];
  const allowedSet = new Set<string>(allowed);
  const out: T[] = [];
  const seen = new Set<string>();
  for (const raw of values) {
    const value = raw.trim();
    if (!value) continue;
    if (!allowedSet.has(value)) {
      throw domainError("VALIDATION_FAILED", { [field]: "invalid_status" });
    }
    if (!seen.has(value)) {
      seen.add(value);
      out.push(value as T);
    }
    if (out.length >= 50) break;
  }
  return out;
}

function parseDateRangeBound(
  value: string | undefined,
  field: string,
  endOfDay: boolean,
): Date | undefined {
  const trimmed = value?.trim();
  if (!trimmed) return undefined;
  const date = parseDateOnly(trimmed, field);
  if (endOfDay) date.setUTCHours(23, 59, 59, 999);
  return date;
}

function parseFiniteMinMax(
  min: number | undefined,
  max: number | undefined,
  field: string,
): { gte?: number; lte?: number } | undefined {
  const range: { gte?: number; lte?: number } = {};
  if (min !== undefined) {
    if (!Number.isFinite(min)) {
      throw domainError("VALIDATION_FAILED", { [field]: "invalid_number" });
    }
    range.gte = Math.trunc(min);
  }
  if (max !== undefined) {
    if (!Number.isFinite(max)) {
      throw domainError("VALIDATION_FAILED", { [field]: "invalid_number" });
    }
    range.lte = Math.trunc(max);
  }
  return range.gte !== undefined || range.lte !== undefined ? range : undefined;
}

function uniqueEmployeeIds(filters: {
  employeeId?: string;
  employeeIds?: readonly string[];
}): string[] {
  const ids = new Set<string>();
  if (filters.employeeId?.trim()) ids.add(filters.employeeId.trim());
  for (const raw of filters.employeeIds ?? []) {
    const id = raw.trim();
    if (id) ids.add(id);
    if (ids.size >= 50) break;
  }
  return [...ids];
}

type SiteFilter = {
  companyId?: string;
  active?: boolean;
};

type ShiftFilter = {
  companyId?: string;
  active?: boolean;
};

type ScheduleFilter = {
  companyId?: string;
  scopeType?: "EMPLOYEE" | "ORG_UNIT" | "COMPANY";
  employeeId?: string;
  orgUnitId?: string;
  shiftId?: string;
  active?: boolean;
};

export async function listSites(
  actor: ActorContext,
  filters: SiteFilter = {},
  tx?: Prisma.TransactionClient,
): Promise<SiteView[]> {
  requireActorIdentity(actor);
  requirePermission(actor, "hris.attendance.read", {
    tenantId: actor.tenantId,
  });
  if (filters.companyId) {
    requirePermission(actor, "hris.attendance.read", {
      tenantId: actor.tenantId,
      companyId: filters.companyId,
    });
  }
  const companyIds = filters.companyId
    ? [filters.companyId]
    : (actor.companyIds ?? []);
  if (companyIds.length === 0) return [];
  const db = readDb(tx);
  const sites = await db.workSite.findMany({
    where: {
      tenantId: actor.tenantId,
      companyId: { in: companyIds },
      ...(filters.active !== undefined ? { active: filters.active } : {}),
    },
    orderBy: [{ name: "asc" }, { id: "asc" }],
  });
  return sites.map(serializeSite);
}

export async function getSite(
  actor: ActorContext,
  siteId: string,
  tx?: Prisma.TransactionClient,
): Promise<SiteView> {
  requireActorIdentity(actor);
  if (typeof siteId !== "string" || siteId.length === 0) {
    throw domainError("VALIDATION_FAILED", { siteId: "must_not_be_empty" });
  }
  const db = readDb(tx);
  const site = await db.workSite.findUnique({ where: { id: siteId } });
  if (!site) {
    throw domainError("NOT_FOUND", { siteId: "not_found" });
  }
  assertTenant(actor, site.tenantId);
  requirePermission(actor, "hris.attendance.read", {
    tenantId: site.tenantId,
    companyId: site.companyId,
  });
  return serializeSite(site);
}

export async function listShifts(
  actor: ActorContext,
  filters: ShiftFilter = {},
  tx?: Prisma.TransactionClient,
): Promise<ShiftView[]> {
  requireActorIdentity(actor);
  requirePermission(actor, "hris.attendance.read", {
    tenantId: actor.tenantId,
  });
  if (filters.companyId) {
    requirePermission(actor, "hris.attendance.read", {
      tenantId: actor.tenantId,
      companyId: filters.companyId,
    });
  }
  const companyIds = filters.companyId
    ? [filters.companyId]
    : (actor.companyIds ?? []);
  if (companyIds.length === 0) return [];
  const db = readDb(tx);
  const shifts = await db.shift.findMany({
    where: {
      tenantId: actor.tenantId,
      ...(filters.companyId
        ? { companyId: filters.companyId }
        : {
            OR: [{ companyId: { in: companyIds } }, { companyId: null }],
          }),
      ...(filters.active !== undefined ? { active: filters.active } : {}),
    },
    orderBy: [{ code: "asc" }, { id: "asc" }],
  });
  return shifts.map(serializeShift);
}

export async function getShift(
  actor: ActorContext,
  shiftId: string,
  tx?: Prisma.TransactionClient,
): Promise<ShiftView> {
  requireActorIdentity(actor);
  if (typeof shiftId !== "string" || shiftId.length === 0) {
    throw domainError("VALIDATION_FAILED", { shiftId: "must_not_be_empty" });
  }
  const db = readDb(tx);
  const shift = await db.shift.findUnique({ where: { id: shiftId } });
  if (!shift) {
    throw domainError("NOT_FOUND", { shiftId: "not_found" });
  }
  assertTenant(actor, shift.tenantId);
  requirePermission(actor, "hris.attendance.read", {
    tenantId: shift.tenantId,
    ...(shift.companyId ? { companyId: shift.companyId } : {}),
  });
  return serializeShift(shift);
}

export async function listSchedules(
  actor: ActorContext,
  filters: ScheduleFilter = {},
  tx?: Prisma.TransactionClient,
): Promise<ScheduleView[]> {
  requireActorIdentity(actor);
  requirePermission(actor, "hris.attendance.read", {
    tenantId: actor.tenantId,
  });
  if (filters.companyId) {
    requirePermission(actor, "hris.attendance.read", {
      tenantId: actor.tenantId,
      companyId: filters.companyId,
    });
  }
  const companyIds = filters.companyId
    ? [filters.companyId]
    : (actor.companyIds ?? []);
  if (companyIds.length === 0) return [];
  const db = readDb(tx);
  const conditions: Prisma.WorkScheduleWhereInput[] = [
    { tenantId: actor.tenantId },
    { companyId: { in: companyIds } },
  ];
  if (filters.scopeType) conditions.push({ scopeType: filters.scopeType });
  if (filters.employeeId) conditions.push({ employeeId: filters.employeeId });
  if (filters.orgUnitId) {
    conditions.push({ targets: { some: { orgUnitId: filters.orgUnitId } } });
  }
  if (filters.shiftId) conditions.push({ shiftId: filters.shiftId });
  const schedules = await db.workSchedule.findMany({
    where: {
      AND: conditions,
      ...(filters.active !== undefined ? { active: filters.active } : {}),
    },
    include: {
      targets: {
        include: {
          orgUnit: {
            select: { id: true, code: true, name: true, type: true },
          },
        },
      },
    },
    orderBy: [{ effectiveFrom: "desc" }, { createdAt: "desc" }, { id: "asc" }],
  });
  return schedules.map(serializeSchedule);
}

const DEFAULT_RANGE_DAYS = 30;
const MAX_RANGE_DAYS = 366;

export type AttendanceRange = {
  from: string;
  to: string;
  fromDate: Date;
  toDate: Date;
};

function eventOccurredWindow(
  from: string,
  to: string,
  timezone: string,
): { gte: Date; lt: Date } {
  return {
    gte: localMidnightUtc(from, timezone),
    lt: localMidnightUtc(addDaysToDateOnly(to, 1), timezone),
  };
}

async function loadCompanyTimezoneMap(
  db: Prisma.TransactionClient,
  tenantId: string,
): Promise<Map<string, string>> {
  const [sites, companies] = await Promise.all([
    db.workSite.findMany({
      where: { tenantId, active: true },
      orderBy: [{ name: "asc" }, { id: "asc" }],
      select: { companyId: true, timezone: true },
    }),
    db.company.findMany({
      where: { tenantId },
      select: { id: true, timezone: true },
    }),
  ]);
  const map = new Map<string, string>();
  for (const site of sites) {
    if (!map.has(site.companyId) && site.timezone) {
      map.set(site.companyId, site.timezone);
    }
  }
  for (const company of companies) {
    if (!map.has(company.id)) {
      map.set(
        company.id,
        company.timezone?.trim() || DEFAULT_ATTENDANCE_TIMEZONE,
      );
    }
  }
  return map;
}

function resolveAttendanceRange(
  input: { from?: string; to?: string },
  now: Date = new Date(),
  defaultTo?: string,
): AttendanceRange {
  const toRaw = input.to?.trim();
  const fromRaw = input.from?.trim();
  const to =
    toRaw && toRaw.length > 0
      ? toRaw
      : defaultTo?.trim() || dateOnlyStringFromUtcDate(now);
  const from =
    fromRaw && fromRaw.length > 0
      ? fromRaw
      : addDaysToDateOnly(to, -DEFAULT_RANGE_DAYS);
  if (!parseDateOnlyString(from)) {
    throw domainError("VALIDATION_FAILED", { from: "must_be_a_date" });
  }
  if (!parseDateOnlyString(to)) {
    throw domainError("VALIDATION_FAILED", { to: "must_be_a_date" });
  }
  const span = daysBetweenDateOnly(from, to);
  if (span < 0) {
    throw domainError("VALIDATION_FAILED", { range: "from_after_to" });
  }
  if (span > MAX_RANGE_DAYS) {
    throw attendanceError("RANGE_TOO_LARGE", 422, {
      range: `max_${MAX_RANGE_DAYS}_days`,
    });
  }
  const fromDate = parseDateOnly(from, "from");
  const toDate = parseDateOnly(to, "to");
  return { from, to, fromDate, toDate };
}

async function defaultToForEmployee(
  db: Prisma.TransactionClient,
  actor: ActorContext,
  employee: AttendanceEmployee,
  now: Date,
): Promise<string> {
  const site = await findPunchSite(db, actor.tenantId, employee, null);
  const timezone = resolveAttendanceTimezone(employee, site);
  return localDateString(now, timezone);
}

async function defaultToForActor(
  db: Prisma.TransactionClient,
  actor: ActorContext,
  now: Date,
): Promise<string> {
  const timezoneByCompany = await loadCompanyTimezoneMap(db, actor.tenantId);
  const companyIds = [...(actor.companyIds ?? [])].sort();
  let timezone: string | undefined;
  for (const companyId of companyIds) {
    const candidate = timezoneByCompany.get(companyId);
    if (candidate) {
      timezone = candidate;
      break;
    }
  }
  if (!timezone) {
    const first = [...timezoneByCompany.entries()].sort(([a], [b]) =>
      a.localeCompare(b),
    )[0];
    timezone = first?.[1];
  }
  return localDateString(now, timezone ?? DEFAULT_ATTENDANCE_TIMEZONE);
}

export type AttendanceDayFilter = {
  employeeId?: string;
  employeeIds?: readonly string[];
  from?: string;
  to?: string;
  status?: AttendanceDayStatus;
  statuses?: readonly AttendanceDayStatus[];
  workedMinutesMin?: number;
  workedMinutesMax?: number;
  lateMinutesMin?: number;
  lateMinutesMax?: number;
  clockInFrom?: string;
  clockInTo?: string;
  clockOutFrom?: string;
  clockOutTo?: string;
  sort?: string;
  limit?: number;
  cursor?: string;
  now?: Date;
};

export async function listAttendanceDays(
  actor: ActorContext,
  filters: AttendanceDayFilter = {},
  tx?: Prisma.TransactionClient,
): Promise<{ data: AttendanceDayView[]; nextCursor: string | null }> {
  requireActorIdentity(actor);
  requirePermission(actor, "hris.attendance.read", {
    tenantId: actor.tenantId,
  });
  const db = readDb(tx);
  const now = filters.now ?? new Date();
  const requestedEmployeeIds = uniqueEmployeeIds(filters);
  let employee: AttendanceEmployee | null = null;
  if (requestedEmployeeIds.length === 1) {
    employee = await assertEmployeeAccessible(
      db,
      actor,
      requestedEmployeeIds[0],
    );
  } else if (requestedEmployeeIds.length > 1) {
    for (const employeeId of requestedEmployeeIds) {
      await assertEmployeeAccessible(db, actor, employeeId);
    }
  }
  const defaultTo = employee
    ? await defaultToForEmployee(db, actor, employee, now)
    : await defaultToForActor(db, actor, now);
  const range = resolveAttendanceRange(filters, now, defaultTo);
  const and: Prisma.AttendanceDayWhereInput[] = [
    { tenantId: actor.tenantId },
    { workDate: { gte: range.fromDate, lte: range.toDate } },
  ];
  if (employee) {
    and.push({ employeeId: employee.id });
  } else if (requestedEmployeeIds.length > 1) {
    and.push({ employeeId: { in: requestedEmployeeIds } });
  } else {
    const scopeWhere = await employeeScopeWhere(actor, db);
    and.push({ employee: scopeWhere });
  }
  const statuses = normalizeEnumFilter(
    [...(filters.statuses ?? []), ...(filters.status ? [filters.status] : [])],
    ATTENDANCE_DAY_STATUSES,
    "status",
  );
  if (statuses.length > 0) {
    and.push({ dayStatus: { in: statuses as AttendanceDayStatus[] } });
  }
  const workedRange = parseFiniteMinMax(
    filters.workedMinutesMin,
    filters.workedMinutesMax,
    "workedMinutes",
  );
  if (workedRange) and.push({ workedMinutes: workedRange });
  const lateRange = parseFiniteMinMax(
    filters.lateMinutesMin,
    filters.lateMinutesMax,
    "lateMinutes",
  );
  if (lateRange) and.push({ lateMinutes: lateRange });
  for (const [column, fromValue, toValue] of [
    ["clockIn", filters.clockInFrom, filters.clockInTo],
    ["clockOut", filters.clockOutFrom, filters.clockOutTo],
  ] as const) {
    const gte = parseDateRangeBound(fromValue, `${column}From`, false);
    const lte = parseDateRangeBound(toValue, `${column}To`, true);
    if (gte || lte) {
      and.push({
        [column === "clockIn" ? "clockInAt" : "clockOutAt"]: {
          ...(gte ? { gte } : {}),
          ...(lte ? { lte } : {}),
        },
      });
    }
  }
  const sort = parseAttendanceSort(filters.sort, [
    "workDate",
    "clockIn",
    "clockOut",
    "worked",
    "late",
    "status",
  ]);
  const direction = sort?.direction ?? "desc";
  const orderBy: Prisma.AttendanceDayOrderByWithRelationInput[] =
    sort?.key === "clockIn"
      ? [{ clockInAt: direction }, { id: direction }]
      : sort?.key === "clockOut"
        ? [{ clockOutAt: direction }, { id: direction }]
        : sort?.key === "worked"
          ? [{ workedMinutes: direction }, { id: direction }]
          : sort?.key === "late"
            ? [{ lateMinutes: direction }, { id: direction }]
            : sort?.key === "status"
              ? [{ dayStatus: direction }, { id: direction }]
              : [{ workDate: direction }, { id: direction }];
  const limit = Math.min(Math.max(filters.limit ?? 100, 1), 200);
  const rows = await db.attendanceDay.findMany({
    where: { AND: and },
    orderBy,
    take: limit + 1,
    ...(filters.cursor ? { cursor: { id: filters.cursor }, skip: 1 } : {}),
  });
  const hasMore = rows.length > limit;
  const data = hasMore ? rows.slice(0, limit) : rows;
  return {
    data: data.map(serializeAttendanceDay),
    nextCursor: hasMore ? (data[data.length - 1]?.id ?? null) : null,
  };
}

export async function getAttendanceDay(
  actor: ActorContext,
  employeeId: string,
  workDate: string,
  tx?: Prisma.TransactionClient,
): Promise<AttendanceDayView> {
  requireActorIdentity(actor);
  requirePermission(actor, "hris.attendance.read", {
    tenantId: actor.tenantId,
  });
  const db = readDb(tx);
  const employee = await assertEmployeeAccessible(db, actor, employeeId);
  const date = parseDateOnly(workDate, "workDate");
  const day = await db.attendanceDay.findUnique({
    where: {
      employeeId_workDate: { employeeId: employee.id, workDate: date },
    },
  });
  if (!day) {
    throw attendanceError("NOT_FOUND", 404, { workDate: "not_found" });
  }
  return serializeAttendanceDay(day);
}

export type AttendanceEventFilter = {
  employeeId?: string;
  from?: string;
  to?: string;
  eventType?: AttendanceEventType;
  limit?: number;
  cursor?: string;
  now?: Date;
};

export async function listAttendanceEvents(
  actor: ActorContext,
  filters: AttendanceEventFilter = {},
  tx?: Prisma.TransactionClient,
): Promise<{ data: AttendanceEventView[]; nextCursor: string | null }> {
  requireActorIdentity(actor);
  requirePermission(actor, "hris.attendance.read", {
    tenantId: actor.tenantId,
  });
  const db = readDb(tx);
  const now = filters.now ?? new Date();
  const employee = filters.employeeId
    ? await assertEmployeeAccessible(db, actor, filters.employeeId)
    : null;
  const defaultTo = employee
    ? await defaultToForEmployee(db, actor, employee, now)
    : await defaultToForActor(db, actor, now);
  const range = resolveAttendanceRange(filters, now, defaultTo);
  const and: Prisma.AttendanceEventWhereInput[] = [
    { tenantId: actor.tenantId },
  ];
  if (employee) {
    const site = await findPunchSite(db, actor.tenantId, employee, null);
    const timezone = resolveAttendanceTimezone(employee, site);
    and.push({ employeeId: employee.id });
    and.push({
      occurredAt: eventOccurredWindow(range.from, range.to, timezone),
    });
  } else {
    const scopeWhere = await employeeScopeWhere(actor, db);
    and.push({ employee: scopeWhere });
    const timezoneByCompany = await loadCompanyTimezoneMap(db, actor.tenantId);
    const byTimezone = new Map<string, string[]>();
    for (const [companyId, timezone] of timezoneByCompany.entries()) {
      const list = byTimezone.get(timezone) ?? [];
      list.push(companyId);
      byTimezone.set(timezone, list);
    }
    if (byTimezone.size > 0) {
      and.push({
        OR: [...byTimezone.entries()].map(([timezone, companyIds]) => ({
          employee: { companyId: { in: companyIds } },
          occurredAt: eventOccurredWindow(range.from, range.to, timezone),
        })),
      });
    } else {
      and.push({
        occurredAt: eventOccurredWindow(
          range.from,
          range.to,
          DEFAULT_ATTENDANCE_TIMEZONE,
        ),
      });
    }
  }
  if (filters.eventType) {
    and.push({ eventType: filters.eventType });
  }
  const limit = Math.min(Math.max(filters.limit ?? 100, 1), 200);
  const rows = await db.attendanceEvent.findMany({
    where: { AND: and },
    orderBy: [{ occurredAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    ...(filters.cursor ? { cursor: { id: filters.cursor }, skip: 1 } : {}),
  });
  const hasMore = rows.length > limit;
  const data = hasMore ? rows.slice(0, limit) : rows;
  return {
    data: data.map(serializeAttendanceEvent),
    nextCursor: hasMore ? (data[data.length - 1]?.id ?? null) : null,
  };
}

export type AttendanceCorrectionFilter = {
  employeeId?: string;
  employeeIds?: readonly string[];
  from?: string;
  to?: string;
  status?: CorrectionStatus;
  statuses?: readonly CorrectionStatus[];
  correctionTypes?: readonly CorrectionType[];
  reason?: string;
  sort?: string;
  limit?: number;
  cursor?: string;
  now?: Date;
};

export async function listAttendanceCorrections(
  actor: ActorContext,
  filters: AttendanceCorrectionFilter = {},
  tx?: Prisma.TransactionClient,
): Promise<{ data: AttendanceCorrectionView[]; nextCursor: string | null }> {
  requireActorIdentity(actor);
  requirePermission(actor, "hris.attendance.read", {
    tenantId: actor.tenantId,
  });
  const db = readDb(tx);
  const now = filters.now ?? new Date();
  const requestedEmployeeIds = uniqueEmployeeIds(filters);
  let employee: AttendanceEmployee | null = null;
  if (requestedEmployeeIds.length === 1) {
    employee = await assertEmployeeAccessible(
      db,
      actor,
      requestedEmployeeIds[0],
    );
  } else if (requestedEmployeeIds.length > 1) {
    for (const employeeId of requestedEmployeeIds) {
      await assertEmployeeAccessible(db, actor, employeeId);
    }
  }
  const defaultTo = employee
    ? await defaultToForEmployee(db, actor, employee, now)
    : await defaultToForActor(db, actor, now);
  const range = resolveAttendanceRange(filters, now, defaultTo);
  const and: Prisma.AttendanceCorrectionWhereInput[] = [
    { tenantId: actor.tenantId },
    { workDate: { gte: range.fromDate, lte: range.toDate } },
  ];
  if (employee) {
    and.push({ employeeId: employee.id });
  } else if (requestedEmployeeIds.length > 1) {
    and.push({ employeeId: { in: requestedEmployeeIds } });
  } else {
    const scopeWhere = await employeeScopeWhere(actor, db);
    and.push({ employee: scopeWhere });
  }
  const statuses = normalizeEnumFilter(
    [...(filters.statuses ?? []), ...(filters.status ? [filters.status] : [])],
    CORRECTION_STATUSES,
    "status",
  );
  if (statuses.length > 0) {
    and.push({ status: { in: statuses as CorrectionStatus[] } });
  }
  const correctionTypes = normalizeEnumFilter(
    filters.correctionTypes,
    CORRECTION_TYPES,
    "correctionType",
  );
  if (correctionTypes.length > 0) {
    and.push({ correctionType: { in: correctionTypes as CorrectionType[] } });
  }
  if (filters.reason?.trim()) {
    and.push({
      reason: {
        contains: filters.reason.trim().slice(0, 120),
        mode: "insensitive",
      },
    });
  }
  const sort = parseAttendanceSort(filters.sort, [
    "employee",
    "workDate",
    "type",
    "status",
    "createdAt",
  ]);
  const direction = sort?.direction ?? "desc";
  const orderBy: Prisma.AttendanceCorrectionOrderByWithRelationInput[] =
    sort?.key === "employee"
      ? [{ employee: { person: { legalName: direction } } }, { id: direction }]
      : sort?.key === "workDate"
        ? [{ workDate: direction }, { id: direction }]
        : sort?.key === "type"
          ? [{ correctionType: direction }, { id: direction }]
          : sort?.key === "status"
            ? [{ status: direction }, { id: direction }]
            : sort?.key === "createdAt"
              ? [{ createdAt: direction }, { id: direction }]
              : [{ createdAt: "desc" }, { id: "desc" }];
  const limit = Math.min(Math.max(filters.limit ?? 100, 1), 200);
  const rows = await db.attendanceCorrection.findMany({
    where: { AND: and },
    orderBy,
    take: limit + 1,
    ...(filters.cursor ? { cursor: { id: filters.cursor }, skip: 1 } : {}),
  });
  const hasMore = rows.length > limit;
  const data = hasMore ? rows.slice(0, limit) : rows;
  return {
    data: data.map(serializeAttendanceCorrection),
    nextCursor: hasMore ? (data[data.length - 1]?.id ?? null) : null,
  };
}

export async function getAttendanceCorrection(
  actor: ActorContext,
  correctionId: string,
  tx?: Prisma.TransactionClient,
): Promise<AttendanceCorrectionView> {
  requireActorIdentity(actor);
  if (typeof correctionId !== "string" || correctionId.trim().length === 0) {
    throw domainError("VALIDATION_FAILED", {
      correctionId: "must_not_be_empty",
    });
  }
  const db = readDb(tx);
  const correction = await db.attendanceCorrection.findUnique({
    where: { id: correctionId },
  });
  if (!correction) {
    throw attendanceError("NOT_FOUND", 404, { correctionId: "not_found" });
  }
  assertTenant(actor, correction.tenantId);
  requirePermission(actor, "hris.attendance.read", {
    tenantId: correction.tenantId,
  });
  await assertEmployeeInScope(actor, correction.employeeId, db);
  return serializeAttendanceCorrection(correction);
}

export type AttendanceExceptionFilter = {
  employeeId?: string;
  employeeIds?: readonly string[];
  workDate?: string;
  from?: string;
  to?: string;
  status?: AttendanceExceptionStatus;
  statuses?: readonly AttendanceExceptionStatus[];
  types?: readonly AttendanceExceptionType[];
  detectedFrom?: string;
  detectedTo?: string;
  sort?: string;
  limit?: number;
};

export async function listAttendanceExceptions(
  actor: ActorContext,
  filters: AttendanceExceptionFilter = {},
  tx?: Prisma.TransactionClient,
): Promise<AttendanceExceptionView[]> {
  requireActorIdentity(actor);
  requirePermission(actor, "hris.attendance.read", {
    tenantId: actor.tenantId,
  });
  const db = readDb(tx);
  const and: Prisma.AttendanceExceptionWhereInput[] = [
    { tenantId: actor.tenantId },
  ];
  const requestedEmployeeIds = uniqueEmployeeIds(filters);
  if (requestedEmployeeIds.length > 0) {
    for (const employeeId of requestedEmployeeIds) {
      await assertEmployeeAccessible(db, actor, employeeId);
    }
    and.push({ employeeId: { in: requestedEmployeeIds } });
  } else {
    const scopeWhere = await employeeScopeWhere(actor, db);
    and.push({ employee: scopeWhere });
  }
  if (filters.workDate) {
    and.push({ workDate: parseDateOnly(filters.workDate, "workDate") });
  }
  const workDateGte = parseDateRangeBound(filters.from, "from", false);
  const workDateLte = parseDateRangeBound(filters.to, "to", true);
  if (workDateGte || workDateLte) {
    and.push({
      workDate: {
        ...(workDateGte ? { gte: workDateGte } : {}),
        ...(workDateLte ? { lte: workDateLte } : {}),
      },
    });
  }
  const statuses = normalizeEnumFilter(
    [...(filters.statuses ?? []), ...(filters.status ? [filters.status] : [])],
    EXCEPTION_STATUSES,
    "status",
  );
  if (statuses.length > 0) {
    and.push({ status: { in: statuses as AttendanceExceptionStatus[] } });
  }
  const types = normalizeEnumFilter(filters.types, EXCEPTION_TYPES, "type");
  if (types.length > 0) {
    and.push({ type: { in: types as AttendanceExceptionType[] } });
  }
  const detectedGte = parseDateRangeBound(
    filters.detectedFrom,
    "detectedFrom",
    false,
  );
  const detectedLte = parseDateRangeBound(
    filters.detectedTo,
    "detectedTo",
    true,
  );
  if (detectedGte || detectedLte) {
    and.push({
      detectedAt: {
        ...(detectedGte ? { gte: detectedGte } : {}),
        ...(detectedLte ? { lte: detectedLte } : {}),
      },
    });
  }
  const sort = parseAttendanceSort(filters.sort, [
    "workDate",
    "type",
    "status",
    "detectedAt",
  ]);
  const direction = sort?.direction ?? "desc";
  const orderBy: Prisma.AttendanceExceptionOrderByWithRelationInput[] =
    sort?.key === "type"
      ? [{ type: direction }, { id: direction }]
      : sort?.key === "status"
        ? [{ status: direction }, { id: direction }]
        : sort?.key === "detectedAt"
          ? [{ detectedAt: direction }, { id: direction }]
          : sort?.key === "workDate"
            ? [{ workDate: direction }, { id: direction }]
            : [{ workDate: "desc" }, { detectedAt: "desc" }, { id: "desc" }];
  const limit = Math.min(Math.max(filters.limit ?? 100, 1), 200);
  const rows = await db.attendanceException.findMany({
    where: { AND: and },
    orderBy,
    take: limit,
  });
  return rows.map(serializeAttendanceException);
}

export async function getSchedule(
  actor: ActorContext,
  scheduleId: string,
  tx?: Prisma.TransactionClient,
): Promise<ScheduleView> {
  requireActorIdentity(actor);
  if (typeof scheduleId !== "string" || scheduleId.length === 0) {
    throw domainError("VALIDATION_FAILED", {
      scheduleId: "must_not_be_empty",
    });
  }
  const db = readDb(tx);
  const schedule = await db.workSchedule.findUnique({
    where: { id: scheduleId },
    include: {
      targets: {
        include: {
          orgUnit: {
            select: { id: true, code: true, name: true, type: true },
          },
        },
      },
    },
  });
  if (!schedule) {
    throw domainError("NOT_FOUND", { scheduleId: "not_found" });
  }
  assertTenant(actor, schedule.tenantId);
  requirePermission(actor, "hris.attendance.read", {
    tenantId: schedule.tenantId,
    companyId: schedule.companyId,
  });
  if (schedule.employeeId) {
    await assertEmployeeInScope(actor, schedule.employeeId, db);
  }
  return serializeSchedule(schedule);
}
