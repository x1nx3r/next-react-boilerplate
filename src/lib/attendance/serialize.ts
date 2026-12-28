import type {
  AttendanceCorrection,
  AttendanceDay,
  AttendanceEvent,
  AttendanceException,
  Shift,
  WorkSchedule,
  WorkSite,
} from "@/generated/prisma/client";

export type SiteView = {
  id: string;
  companyId: string;
  name: string;
  address: string | null;
  timezone: string;
  latitude: number | null;
  longitude: number | null;
  radiusM: number;
  active: boolean;
  createdAt: string;
  updatedAt: string;
};

export type ShiftView = {
  id: string;
  companyId: string | null;
  code: string;
  name: string;
  startMinute: number;
  endMinute: number;
  crossesMidnight: boolean;
  breakMinutes: number;
  lateToleranceMinutes: number;
  active: boolean;
  createdAt: string;
  updatedAt: string;
};

export type ScheduleOrgUnitView = {
  id: string;
  code: string;
  name: string;
  type: "DIVISION" | "DEPARTMENT" | "TEAM";
};

export type ScheduleView = {
  id: string;
  companyId: string;
  scopeType: "EMPLOYEE" | "ORG_UNIT" | "COMPANY";
  employeeId: string | null;
  shiftId: string | null;
  orgUnitIds: string[];
  orgUnits: ScheduleOrgUnitView[];
  effectiveFrom: string;
  effectiveTo: string | null;
  workDays: number[];
  active: boolean;
  createdAt: string;
  updatedAt: string;
};

export function decimalToNumber(
  value: { toNumber?: () => number } | number | null,
): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "number") return value;
  if (typeof value.toNumber === "function") return value.toNumber();
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function serializeSite(site: WorkSite): SiteView {
  return {
    id: site.id,
    companyId: site.companyId,
    name: site.name,
    address: site.address,
    timezone: site.timezone,
    latitude: decimalToNumber(site.latitude),
    longitude: decimalToNumber(site.longitude),
    radiusM: site.radiusM,
    active: site.active,
    createdAt: site.createdAt.toISOString(),
    updatedAt: site.updatedAt.toISOString(),
  };
}

export function serializeShift(shift: Shift): ShiftView {
  return {
    id: shift.id,
    companyId: shift.companyId,
    code: shift.code,
    name: shift.name,
    startMinute: shift.startMinute,
    endMinute: shift.endMinute,
    crossesMidnight: shift.crossesMidnight,
    breakMinutes: shift.breakMinutes,
    lateToleranceMinutes: shift.lateToleranceMinutes,
    active: shift.active,
    createdAt: shift.createdAt.toISOString(),
    updatedAt: shift.updatedAt.toISOString(),
  };
}

export type AttendanceEventView = {
  id: string;
  tenantId: string;
  employeeId: string;
  eventType: AttendanceEvent["eventType"];
  sourceType: AttendanceEvent["sourceType"];
  occurredAt: string;
  receivedAt: string;
  workMode: AttendanceEvent["workMode"];
  latitude: number | null;
  longitude: number | null;
  accuracyM: number | null;
  siteId: string | null;
  geofenceResult: AttendanceEvent["geofenceResult"];
  photoDocumentId: string | null;
  deviceId: string | null;
  rawPayloadRef: string | null;
  normalizedStatus: AttendanceEvent["normalizedStatus"];
  capturedOffline: boolean;
  idempotencyKey: string | null;
  correctsEventId: string | null;
  batchId: string | null;
  createdBy: string | null;
  createdAt: string;
};

export function serializeAttendanceEvent(
  event: AttendanceEvent,
): AttendanceEventView {
  return {
    id: event.id,
    tenantId: event.tenantId,
    employeeId: event.employeeId,
    eventType: event.eventType,
    sourceType: event.sourceType,
    occurredAt: event.occurredAt.toISOString(),
    receivedAt: event.receivedAt.toISOString(),
    workMode: event.workMode,
    latitude: decimalToNumber(event.latitude),
    longitude: decimalToNumber(event.longitude),
    accuracyM: event.accuracyM,
    siteId: event.siteId,
    geofenceResult: event.geofenceResult,
    photoDocumentId: event.photoDocumentId,
    deviceId: event.deviceId,
    rawPayloadRef: event.rawPayloadRef,
    normalizedStatus: event.normalizedStatus,
    capturedOffline: event.capturedOffline,
    idempotencyKey: event.idempotencyKey,
    correctsEventId: event.correctsEventId,
    batchId: event.batchId,
    createdBy: event.createdBy,
    createdAt: event.createdAt.toISOString(),
  };
}

export type AttendanceDayView = {
  id: string;
  employeeId: string;
  workDate: string;
  timezone: string;
  clockInAt: string | null;
  clockOutAt: string | null;
  workedMinutes: number;
  lateMinutes: number;
  overtimeMinutes: number;
  dayStatus: AttendanceDay["dayStatus"];
  workMode: AttendanceDay["workMode"];
  geofenceResult: AttendanceDay["geofenceResult"];
  computedAt: string;
  version: number;
};

export function serializeAttendanceDay(day: AttendanceDay): AttendanceDayView {
  return {
    id: day.id,
    employeeId: day.employeeId,
    workDate: day.workDate.toISOString().slice(0, 10),
    timezone: day.timezone,
    clockInAt: day.clockInAt ? day.clockInAt.toISOString() : null,
    clockOutAt: day.clockOutAt ? day.clockOutAt.toISOString() : null,
    workedMinutes: day.workedMinutes,
    lateMinutes: day.lateMinutes,
    overtimeMinutes: 0,
    dayStatus: day.dayStatus,
    workMode: day.workMode,
    geofenceResult: day.geofenceResult,
    computedAt: day.computedAt.toISOString(),
    version: day.version,
  };
}

export type AttendanceExceptionView = {
  id: string;
  employeeId: string;
  workDate: string;
  type: AttendanceException["type"];
  status: AttendanceException["status"];
  detectedAt: string;
};

export function serializeAttendanceException(
  exception: AttendanceException,
): AttendanceExceptionView {
  return {
    id: exception.id,
    employeeId: exception.employeeId,
    workDate: exception.workDate.toISOString().slice(0, 10),
    type: exception.type,
    status: exception.status,
    detectedAt: exception.detectedAt.toISOString(),
  };
}

export type AttendanceCorrectionView = {
  id: string;
  employeeId: string;
  exceptionId: string | null;
  workDate: string;
  correctionType: AttendanceCorrection["correctionType"];
  proposedTime: string | null;
  reason: string;
  attachmentDocumentId: string | null;
  status: AttendanceCorrection["status"];
  workflowInstanceId: string | null;
  requestedBy: string;
  decidedBy: string | null;
  decidedAt: string | null;
  batchId: string | null;
  createdAt: string;
  updatedAt: string;
};

export function serializeAttendanceCorrection(
  correction: AttendanceCorrection,
): AttendanceCorrectionView {
  return {
    id: correction.id,
    employeeId: correction.employeeId,
    exceptionId: correction.exceptionId,
    workDate: correction.workDate.toISOString().slice(0, 10),
    correctionType: correction.correctionType,
    proposedTime: correction.proposedTime
      ? correction.proposedTime.toISOString()
      : null,
    reason: correction.reason,
    attachmentDocumentId: correction.attachmentDocumentId,
    status: correction.status,
    workflowInstanceId: correction.workflowInstanceId,
    requestedBy: correction.requestedBy,
    decidedBy: correction.decidedBy,
    decidedAt: correction.decidedAt ? correction.decidedAt.toISOString() : null,
    batchId: correction.batchId,
    createdAt: correction.createdAt.toISOString(),
    updatedAt: correction.updatedAt.toISOString(),
  };
}

export type ScheduleSerializable = WorkSchedule & {
  targets?: Array<{
    orgUnit: ScheduleOrgUnitView;
  }>;
};

export function serializeSchedule(
  schedule: ScheduleSerializable,
): ScheduleView {
  const orgUnits = [...(schedule.targets ?? [])]
    .map((target) => target.orgUnit)
    .sort((a, b) => a.code.localeCompare(b.code) || a.id.localeCompare(b.id));
  return {
    id: schedule.id,
    companyId: schedule.companyId,
    scopeType: schedule.scopeType,
    employeeId: schedule.employeeId,
    shiftId: schedule.shiftId,
    orgUnitIds: orgUnits.map((unit) => unit.id),
    orgUnits,
    effectiveFrom: schedule.effectiveFrom.toISOString().slice(0, 10),
    effectiveTo: schedule.effectiveTo
      ? schedule.effectiveTo.toISOString().slice(0, 10)
      : null,
    workDays: [...schedule.workDays],
    active: schedule.active,
    createdAt: schedule.createdAt.toISOString(),
    updatedAt: schedule.updatedAt.toISOString(),
  };
}
