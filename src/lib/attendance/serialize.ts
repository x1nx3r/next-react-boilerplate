import type { Shift, WorkSchedule, WorkSite } from "@/generated/prisma/client";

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

export type ScheduleView = {
  id: string;
  employeeId: string;
  shiftId: string | null;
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

export function serializeSchedule(schedule: WorkSchedule): ScheduleView {
  return {
    id: schedule.id,
    employeeId: schedule.employeeId,
    shiftId: schedule.shiftId,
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
