import type { Prisma } from "../../src/generated/prisma/client";
import type { SeedContext } from "./context";
import type { TenantOrgData } from "./org-people";
import {
  addDays,
  dayOnly,
  insertBatches,
  seedChance,
  seedInt,
  seedPick,
  sid,
  type TenantInfo,
} from "./helpers";
import { seedWorkflowForEntity } from "./workflows";

type AttendanceShift = {
  id: string;
  code: string;
  startMinute: number;
  endMinute: number;
  crossesMidnight: boolean;
  breakMinutes: number;
};

const SITE_TEMPLATES = [
  {
    name: "STC HQ",
    address: "Karawang, Jawa Barat",
    lat: -6.3047,
    lng: 107.3,
    radius: 150,
  },
  {
    name: "Jakarta Office",
    address: "Jl. Jend. Sudirman, Jakarta",
    lat: -6.2088,
    lng: 106.8456,
    radius: 200,
  },
  {
    name: "Surabaya Branch",
    address: "Jl. Ahmad Yani, Surabaya",
    lat: -7.2575,
    lng: 112.7521,
    radius: 150,
  },
  {
    name: "Bandung Studio",
    address: "Jl. Asia Afrika, Bandung",
    lat: -6.9175,
    lng: 107.6191,
    radius: 150,
  },
];

const SHIFT_TEMPLATES = [
  {
    code: "DAY",
    name: "Day Shift",
    start: 8 * 60,
    end: 17 * 60,
    crosses: false,
    breakMin: 60,
    late: 0,
  },
  {
    code: "NIGHT",
    name: "Night Shift",
    start: 20 * 60,
    end: 5 * 60,
    crosses: true,
    breakMin: 60,
    late: 0,
  },
  {
    code: "MORNING",
    name: "Morning Shift",
    start: 6 * 60,
    end: 15 * 60,
    crosses: false,
    breakMin: 45,
    late: 5,
  },
  {
    code: "FLEXIBLE",
    name: "Flexible Shift",
    start: 9 * 60,
    end: 18 * 60,
    crosses: false,
    breakMin: 60,
    late: 15,
  },
  {
    code: "HALF_DAY",
    name: "Half Day Shift",
    start: 8 * 60,
    end: 12 * 60,
    crosses: false,
    breakMin: 0,
    late: 0,
  },
];

const LEAVE_TYPE_TEMPLATES: Array<{
  code: string;
  name: string;
  unit: "DAY" | "HOUR";
  paid: boolean;
  accrualMethod: "ANNUAL_GRANT" | "MONTHLY" | "NONE";
  annualQuota: string | null;
  carryForwardCap: string | null;
  expiryPolicy: unknown;
  requiresAttachment: boolean;
  payrollImpact: boolean;
}> = [
  {
    code: "ANNUAL",
    name: "Annual Leave",
    unit: "DAY",
    paid: true,
    accrualMethod: "MONTHLY",
    annualQuota: "12",
    carryForwardCap: "6",
    expiryPolicy: { carryForwardPct: 50, expiry: "03-31" },
    requiresAttachment: false,
    payrollImpact: false,
  },
  {
    code: "SICK",
    name: "Sick Leave",
    unit: "DAY",
    paid: true,
    accrualMethod: "NONE",
    annualQuota: null,
    carryForwardCap: null,
    expiryPolicy: { attachmentRequiredOverDays: 2 },
    requiresAttachment: true,
    payrollImpact: false,
  },
  {
    code: "UNPAID",
    name: "Unpaid Leave",
    unit: "DAY",
    paid: false,
    accrualMethod: "NONE",
    annualQuota: null,
    carryForwardCap: null,
    expiryPolicy: null,
    requiresAttachment: false,
    payrollImpact: true,
  },
  {
    code: "MATERNITY",
    name: "Maternity Leave",
    unit: "DAY",
    paid: true,
    accrualMethod: "NONE",
    annualQuota: "90",
    carryForwardCap: null,
    expiryPolicy: null,
    requiresAttachment: true,
    payrollImpact: false,
  },
  {
    code: "PATERNITY",
    name: "Paternity Leave",
    unit: "DAY",
    paid: true,
    accrualMethod: "NONE",
    annualQuota: "3",
    carryForwardCap: null,
    expiryPolicy: null,
    requiresAttachment: false,
    payrollImpact: false,
  },
  {
    code: "STUDY",
    name: "Study Leave",
    unit: "DAY",
    paid: false,
    accrualMethod: "NONE",
    annualQuota: "5",
    carryForwardCap: null,
    expiryPolicy: null,
    requiresAttachment: true,
    payrollImpact: true,
  },
  {
    code: "COMPASSIONATE",
    name: "Compassionate Leave",
    unit: "DAY",
    paid: true,
    accrualMethod: "NONE",
    annualQuota: "3",
    carryForwardCap: null,
    expiryPolicy: null,
    requiresAttachment: false,
    payrollImpact: false,
  },
];

function isoDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

async function seedSitesAndShifts(
  ctx: SeedContext,
  tenant: TenantInfo,
): Promise<{
  sites: Array<{ id: string; name: string; lat: number; lng: number }>;
  shifts: AttendanceShift[];
}> {
  const count = ctx.config.workSiteCount[tenant.code];
  const existing = await ctx.prisma.workSite.findMany({
    where: { tenantId: tenant.tenantId, companyId: tenant.companyId },
  });
  const sites: Array<{ id: string; name: string; lat: number; lng: number }> =
    [];
  for (let i = 0; i < count; i += 1) {
    const template =
      tenant.code === "STC"
        ? (SITE_TEMPLATES[i] ?? SITE_TEMPLATES[0]!)
        : i === 0
          ? { ...SITE_TEMPLATES[0]!, name: `${tenant.code} HQ` }
          : (SITE_TEMPLATES[i] ?? SITE_TEMPLATES[1]!);
    const existingSite =
      (tenant.code === "STC" && i === 0
        ? existing.find((row) => row.name === "STC HQ")
        : undefined) ?? existing.find((row) => row.name === template.name);
    const id = existingSite?.id ?? sid(`seed:site:${tenant.code}:${i}`);
    const data = {
      tenantId: tenant.tenantId,
      companyId: tenant.companyId,
      name: template.name,
      address: template.address,
      timezone: "Asia/Jakarta",
      latitude: template.lat,
      longitude: template.lng,
      radiusM: template.radius,
      active: true,
    };
    if (existingSite) {
      await ctx.prisma.workSite.update({ where: { id }, data });
    } else {
      await ctx.prisma.workSite.create({ data: { id, ...data } });
    }
    sites.push({
      id,
      name: template.name,
      lat: template.lat,
      lng: template.lng,
    });
  }

  const shifts: AttendanceShift[] = [];
  const shiftCount = tenant.code === "STC" ? SHIFT_TEMPLATES.length : 3;
  for (const template of SHIFT_TEMPLATES.slice(0, shiftCount)) {
    const record = await ctx.prisma.shift.upsert({
      where: {
        tenantId_code: { tenantId: tenant.tenantId, code: template.code },
      },
      update: {
        companyId: tenant.companyId,
        name: template.name,
        startMinute: template.start,
        endMinute: template.end,
        crossesMidnight: template.crosses,
        breakMinutes: template.breakMin,
        lateToleranceMinutes: template.late,
        active: true,
      },
      create: {
        id: sid(`seed:shift:${tenant.code}:${template.code}`),
        tenantId: tenant.tenantId,
        companyId: tenant.companyId,
        code: template.code,
        name: template.name,
        startMinute: template.start,
        endMinute: template.end,
        crossesMidnight: template.crosses,
        breakMinutes: template.breakMin,
        lateToleranceMinutes: template.late,
        active: true,
      },
    });
    shifts.push({
      id: record.id,
      code: record.code,
      startMinute: template.start,
      endMinute: template.end,
      crossesMidnight: template.crosses,
      breakMinutes: template.breakMin,
    });
  }
  return { sites, shifts };
}

type EmployeeScheduleInfo = {
  shift: AttendanceShift;
  workDays: number[];
};

async function seedSchedules(
  ctx: SeedContext,
  tenant: TenantInfo,
  org: TenantOrgData,
  shifts: AttendanceShift[],
): Promise<Map<string, EmployeeScheduleInfo>> {
  const result = new Map<string, EmployeeScheduleInfo>();
  if (shifts.length === 0) return result;
  const anchor = dayOnly(ctx.anchor);
  const effectiveFrom = new Date(Date.UTC(anchor.getUTCFullYear(), 0, 1));
  const baselineShift =
    shifts.find((shift) => shift.code === "DAY") ?? shifts[0]!;
  const baselineWorkDays = [1, 2, 3, 4, 5];
  const existingBaseline = await ctx.prisma.workSchedule.findFirst({
    where: {
      tenantId: tenant.tenantId,
      companyId: tenant.companyId,
      scopeType: "COMPANY",
      employeeId: null,
    },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { id: true },
  });
  const baselineId =
    existingBaseline?.id ?? sid(`seed:schedule:${tenant.code}:company`);
  const baselineData = {
    tenantId: tenant.tenantId,
    companyId: tenant.companyId,
    scopeType: "COMPANY" as const,
    employeeId: null,
    shiftId: baselineShift.id,
    effectiveFrom,
    effectiveTo: null,
    workDays: baselineWorkDays,
    active: true,
  };
  await ctx.prisma.workSchedule.deleteMany({
    where: {
      tenantId: tenant.tenantId,
      companyId: tenant.companyId,
      scopeType: "COMPANY",
      id: { not: baselineId },
    },
  });
  await ctx.prisma.workSchedule.upsert({
    where: { id: baselineId },
    update: baselineData,
    create: { id: baselineId, ...baselineData },
  });

  const divisionSchedules = new Map<string, EmployeeScheduleInfo>();
  const divisions = org.units.filter(
    (unit) => unit.companyId === tenant.companyId && unit.type === "DIVISION",
  );
  for (const unit of divisions) {
    const key = `schedule:${tenant.code}:division:${unit.id}`;
    const shift = seedPick(key, shifts);
    const workDays = seedChance(`${key}:six`, 0.1)
      ? [1, 2, 3, 4, 5, 6]
      : [1, 2, 3, 4, 5];
    const scheduleId = sid(`${key}:current`);
    const data = {
      tenantId: tenant.tenantId,
      companyId: tenant.companyId,
      scopeType: "ORG_UNIT" as const,
      employeeId: null,
      shiftId: shift.id,
      effectiveFrom,
      effectiveTo: null,
      workDays,
      active: true,
    };
    await ctx.prisma.workSchedule.upsert({
      where: { id: scheduleId },
      update: data,
      create: { id: scheduleId, ...data },
    });
    await ctx.prisma.workScheduleOrgUnit.deleteMany({
      where: { scheduleId },
    });
    await ctx.prisma.workScheduleOrgUnit.createMany({
      data: [{ scheduleId, orgUnitId: unit.id }],
      skipDuplicates: true,
    });
    divisionSchedules.set(unit.id, { shift, workDays });
  }

  const unitById = new Map(org.units.map((unit) => [unit.id, unit]));
  const eligible = org.employees.filter(
    (e) => !["TERMINATED", "ARCHIVED"].includes(e.status),
  );
  for (const employee of eligible) {
    let info: EmployeeScheduleInfo | undefined;
    const seen = new Set<string>();
    let currentId = employee.orgUnitId;
    while (currentId && !seen.has(currentId)) {
      seen.add(currentId);
      const direct = divisionSchedules.get(currentId);
      if (direct) {
        info = direct;
        break;
      }
      currentId = unitById.get(currentId)?.parentId ?? null;
    }
    result.set(
      employee.id,
      info ?? { shift: baselineShift, workDays: baselineWorkDays },
    );
  }
  return result;
}

async function seedAttendance(
  ctx: SeedContext,
  tenant: TenantInfo,
  org: TenantOrgData,
  sites: Array<{ id: string; name: string; lat: number; lng: number }>,
  schedules: Map<string, EmployeeScheduleInfo>,
): Promise<void> {
  if (ctx.config.attendanceDays <= 0) return;
  const anchor = dayOnly(ctx.anchor);
  const eligible = org.employees.filter(
    (e) =>
      !["TERMINATED", "ARCHIVED", "PREBOARDING"].includes(e.status) &&
      e.startDate.getTime() <= anchor.getTime(),
  );
  const selectedCount = Math.max(
    1,
    Math.min(
      eligible.length,
      Math.round(eligible.length * ctx.config.attendanceEmployeeShare),
    ),
  );
  const selected = eligible.slice(0, selectedCount);
  const events: Prisma.AttendanceEventCreateManyInput[] = [];
  const days: Prisma.AttendanceDayCreateManyInput[] = [];

  for (const employee of selected) {
    const site = seedPick(`att:site:${tenant.code}:${employee.id}`, sites);
    const schedule = schedules.get(employee.id);
    if (!schedule) continue;
    const shiftDurationMinutes = schedule.shift.crossesMidnight
      ? 1440 - schedule.shift.startMinute + schedule.shift.endMinute
      : schedule.shift.endMinute - schedule.shift.startMinute;
    for (let back = ctx.config.attendanceDays; back >= 1; back -= 1) {
      const workDate = addDays(anchor, -back);
      if (!schedule.workDays.includes(workDate.getUTCDay())) continue;
      if (workDate.getTime() < dayOnly(employee.startDate).getTime()) continue;
      const dayKey = `att:${tenant.code}:${employee.id}:${isoDay(workDate)}`;
      if (!seedChance(`${dayKey}:work`, 0.86)) {
        const status = seedPick(`${dayKey}:nostatus`, [
          "ABSENT",
          "LEAVE",
          "HOLIDAY",
          "PENDING",
        ]);
        days.push({
          id: sid(`seed:${dayKey}:day`),
          tenantId: tenant.tenantId,
          employeeId: employee.id,
          workDate,
          timezone: "Asia/Jakarta",
          clockInAt: null,
          clockOutAt: null,
          workedMinutes: 0,
          lateMinutes: 0,
          dayStatus: status as Prisma.AttendanceDayCreateManyInput["dayStatus"],
          workMode: null,
          geofenceResult: null,
          computedAt: workDate,
          version: 0,
          createdAt: workDate,
          updatedAt: workDate,
        });
        continue;
      }
      const late = seedChance(`${dayKey}:late`, 0.14);
      const missingOut = false;
      const wfh = seedChance(`${dayKey}:wfh`, 0.18);
      const source = seedPick(`${dayKey}:source`, [
        "MOBILE",
        "BIOMETRIC",
        "IMPORT",
        "ADMIN",
      ]);
      const checkInMinutes =
        schedule.shift.startMinute +
        (late
          ? seedInt(`${dayKey}:lateby`, 12, 55)
          : seedInt(`${dayKey}:early`, -10, 5));
      const checkoutDelta = schedule.shift.crossesMidnight
        ? -seedInt(`${dayKey}:out`, 0, 20)
        : seedInt(`${dayKey}:out`, 0, 45);
      const checkOutMinutes = missingOut
        ? null
        : schedule.shift.startMinute + shiftDurationMinutes + checkoutDelta;
      // workDate is a UTC-midnight date-only value; shift local Asia/Jakarta
      // wall-clock minutes into UTC (UTC+7) so attendance day windows match.
      const localOffsetMinutes = -7 * 60;
      const inTime = new Date(
        workDate.getTime() + (checkInMinutes + localOffsetMinutes) * 60 * 1000,
      );
      const outTime =
        checkOutMinutes === null
          ? null
          : new Date(
              workDate.getTime() +
                (checkOutMinutes + localOffsetMinutes) * 60 * 1000,
            );
      const geo = wfh
        ? "NOT_APPLICABLE"
        : seedChance(`${dayKey}:outside`, 0.07)
          ? "OUTSIDE"
          : "INSIDE";
      events.push({
        id: sid(`seed:${dayKey}:in`),
        tenantId: tenant.tenantId,
        employeeId: employee.id,
        eventType: "CLOCK_IN",
        sourceType:
          source as Prisma.AttendanceEventCreateManyInput["sourceType"],
        occurredAt: inTime,
        receivedAt: inTime,
        workMode: wfh
          ? "WFH"
          : seedChance(`${dayKey}:hybrid`, 0.1)
            ? "HYBRID"
            : "WFO",
        latitude: wfh ? null : site.lat + (geo === "OUTSIDE" ? 0.01 : 0),
        longitude: wfh ? null : site.lng + (geo === "OUTSIDE" ? 0.01 : 0),
        accuracyM: 15,
        siteId: wfh ? null : site.id,
        geofenceResult: geo,
        photoDocumentId: null,
        deviceId: `device-${tenant.code}-${employee.employeeCode}`,
        rawPayloadRef: null,
        normalizedStatus: "VALID",
        capturedOffline: seedChance(`${dayKey}:offline`, 0.03),
        idempotencyKey: sid(`seed:idem:${dayKey}:in`),
        correctsEventId: null,
        batchId: null,
        createdBy: employee.userId,
        createdAt: inTime,
        updatedAt: inTime,
      });
      if (outTime) {
        events.push({
          id: sid(`seed:${dayKey}:out`),
          tenantId: tenant.tenantId,
          employeeId: employee.id,
          eventType: "CLOCK_OUT",
          sourceType:
            source as Prisma.AttendanceEventCreateManyInput["sourceType"],
          occurredAt: outTime,
          receivedAt: outTime,
          workMode: wfh ? "WFH" : "WFO",
          latitude: wfh ? null : site.lat,
          longitude: wfh ? null : site.lng,
          accuracyM: 15,
          siteId: wfh ? null : site.id,
          geofenceResult: geo,
          photoDocumentId: null,
          deviceId: `device-${tenant.code}-${employee.employeeCode}`,
          rawPayloadRef: null,
          normalizedStatus: "VALID",
          capturedOffline: false,
          idempotencyKey: sid(`seed:idem:${dayKey}:out`),
          correctsEventId: null,
          batchId: null,
          createdBy: employee.userId,
          createdAt: outTime,
          updatedAt: outTime,
        });
      }
      const lateMinutes = late
        ? Math.max(0, checkInMinutes - schedule.shift.startMinute)
        : 0;
      const workedMinutes = outTime
        ? Math.max(
            0,
            Math.round((outTime.getTime() - inTime.getTime()) / 60000) -
              schedule.shift.breakMinutes,
          )
        : 0;
      days.push({
        id: sid(`seed:${dayKey}:day`),
        tenantId: tenant.tenantId,
        employeeId: employee.id,
        workDate,
        timezone: "Asia/Jakarta",
        clockInAt: inTime,
        clockOutAt: outTime,
        workedMinutes,
        lateMinutes,
        dayStatus: missingOut ? "EXCEPTION" : late ? "LATE" : "PRESENT",
        workMode: wfh ? "WFH" : "WFO",
        geofenceResult: geo,
        computedAt: addDays(workDate, 1),
        version: 1,
        createdAt: workDate,
        updatedAt: addDays(workDate, 1),
      });
    }
  }
  await insertBatches(events, (batch) =>
    ctx.prisma.attendanceEvent.createMany({
      data: batch,
      skipDuplicates: true,
    }),
  );
  await insertBatches(days, (batch) =>
    ctx.prisma.attendanceDay.createMany({ data: batch, skipDuplicates: true }),
  );

  // Exceptions + corrections linked to selected days.
  const exceptionCount =
    tenant.code === "STC"
      ? Math.min(160, days.length)
      : Math.min(40, days.length);
  const exceptionRows: Prisma.AttendanceExceptionCreateManyInput[] = [];
  const correctionCandidates: Array<{
    employeeId: string;
    workDate: Date;
    exceptionId: string;
    type: "MISSING_IN" | "MISSING_OUT";
  }> = [];
  for (let i = 0; i < exceptionCount; i += 1) {
    const day = days[(i * 37) % days.length]!;
    const type = (i % 2 === 0 ? "MISSING_OUT" : "MISSING_IN") as
      "MISSING_IN" | "MISSING_OUT";
    const status = seedPick(`att-exc:${tenant.code}:${i}:status`, [
      "OPEN",
      "OPEN",
      "PENDING",
      "APPROVED",
      "APPROVED",
      "REJECTED",
      "CANCELLED",
    ]);
    const id = sid(`seed:att-exception:${tenant.code}:${i}`);
    const workDate = new Date(day.workDate as string | Date);
    exceptionRows.push({
      id,
      tenantId: tenant.tenantId,
      employeeId: day.employeeId,
      workDate,
      type,
      status: status as Prisma.AttendanceExceptionCreateManyInput["status"],
      detectedAt: addDays(workDate, 1),
      createdAt: addDays(workDate, 1),
      updatedAt: addDays(workDate, 1),
    });
    if (i < Math.max(1, Math.floor(exceptionCount * 0.6))) {
      correctionCandidates.push({
        employeeId: day.employeeId,
        workDate,
        exceptionId: id,
        type,
      });
    }
  }
  if (exceptionRows.length > 0) {
    await insertBatches(exceptionRows, (batch) =>
      ctx.prisma.attendanceException.createMany({
        data: batch,
        skipDuplicates: true,
      }),
    );
  }
  const corrections: Prisma.AttendanceCorrectionCreateManyInput[] = [];
  const correctionStatuses = [
    "PENDING",
    "APPROVED",
    "APPROVED",
    "REJECTED",
    "RETURNED",
    "CANCELLED",
  ] as const;
  for (let i = 0; i < correctionCandidates.length; i += 1) {
    const candidate = correctionCandidates[i]!;
    const employee = org.employees.find((e) => e.id === candidate.employeeId);
    if (!employee?.userId) continue;
    const status = seedPick(
      `att-corr:${tenant.code}:${i}:status`,
      correctionStatuses,
    );
    const id = sid(`seed:att-correction:${tenant.code}:${i}`);
    const workflowStatus =
      status === "APPROVED"
        ? "APPROVED"
        : status === "REJECTED"
          ? "REJECTED"
          : status === "RETURNED"
            ? "RETURNED"
            : status === "CANCELLED"
              ? "CANCELLED"
              : "IN_REVIEW";
    const workflowInstanceId = await seedWorkflowForEntity(ctx, {
      tenant,
      type: "ATTENDANCE_CORRECTION",
      entityType: "AttendanceCorrection",
      entityId: id,
      status: workflowStatus,
      requestedBy: employee.userId,
      approverUserId: org.hrdUserId ?? employee.userId,
      companyId: tenant.companyId,
      startedAt: addDays(candidate.workDate, 2),
      comment: "Seeded attendance correction",
    });
    const decided =
      status === "APPROVED" || status === "REJECTED" || status === "RETURNED";
    corrections.push({
      id,
      tenantId: tenant.tenantId,
      employeeId: candidate.employeeId,
      exceptionId: candidate.exceptionId,
      workDate: candidate.workDate,
      correctionType:
        candidate.type === "MISSING_IN" ? "MISSING_OUT" : "WRONG_TIME",
      proposedTime: addDays(
        candidate.workDate,
        candidate.type === "MISSING_IN" ? 1 : 0,
      ),
      reason: seedPick(`att-corr:${tenant.code}:${i}:reason`, [
        "Forgot to punch in",
        "Client visit outside geofence",
        "Biometric device was offline",
        "Assistant verified attendance",
      ]),
      attachmentDocumentId: null,
      status,
      workflowInstanceId,
      requestedBy: employee.userId,
      decidedBy: decided ? (org.hrdUserId ?? employee.userId) : null,
      decidedAt: decided ? addDays(candidate.workDate, 3) : null,
      batchId: i % 9 === 0 ? sid(`seed:att-batch:${tenant.code}:${i}`) : null,
      createdAt: addDays(candidate.workDate, 2),
      updatedAt: decided
        ? addDays(candidate.workDate, 3)
        : addDays(candidate.workDate, 2),
    });
  }
  if (corrections.length > 0) {
    await insertBatches(corrections, (batch) =>
      ctx.prisma.attendanceCorrection.createMany({
        data: batch,
        skipDuplicates: true,
      }),
    );
  }
}

export async function seedAttendanceLeaveExt(
  ctx: SeedContext,
  org: Record<"STC" | "TCN" | "TCL", TenantOrgData>,
): Promise<void> {
  for (const tenant of Object.values(ctx.tenants)) {
    const tenantOrg = org[tenant.code];
    const { sites, shifts } = await seedSitesAndShifts(ctx, tenant);
    const schedules = await seedSchedules(ctx, tenant, tenantOrg, shifts);
    await seedAttendance(ctx, tenant, tenantOrg, sites, schedules);

    // Leave types
    const leaveTypeRecords: Array<{
      id: string;
      code: string;
      name: string;
      unit: "DAY" | "HOUR";
      annualQuota: string | null;
      accrualMethod: "ANNUAL_GRANT" | "MONTHLY" | "NONE";
    }> = [];
    const leaveTypes =
      tenant.code === "STC"
        ? LEAVE_TYPE_TEMPLATES
        : LEAVE_TYPE_TEMPLATES.slice(0, 5);
    for (const template of leaveTypes) {
      const record = await ctx.prisma.leaveType.upsert({
        where: {
          tenantId_code: { tenantId: tenant.tenantId, code: template.code },
        },
        update: {
          name: template.name,
          unit: template.unit,
          paid: template.paid,
          accrualMethod: template.accrualMethod,
          annualQuota: template.annualQuota,
          carryForwardCap: template.carryForwardCap,
          expiryPolicy: (template.expiryPolicy ?? undefined) as
            Prisma.InputJsonValue | undefined,
          requiresAttachment: template.requiresAttachment,
          payrollImpact: template.payrollImpact,
          eligibleEmploymentTypes: ["FULL_TIME", "CONTRACT"],
          active: true,
        },
        create: {
          id: sid(`seed:leave-type:${tenant.code}:${template.code}`),
          tenantId: tenant.tenantId,
          code: template.code,
          name: template.name,
          unit: template.unit,
          paid: template.paid,
          accrualMethod: template.accrualMethod,
          annualQuota: template.annualQuota,
          carryForwardCap: template.carryForwardCap,
          expiryPolicy: (template.expiryPolicy ?? undefined) as
            Prisma.InputJsonValue | undefined,
          requiresAttachment: template.requiresAttachment,
          payrollImpact: template.payrollImpact,
          eligibleEmploymentTypes: ["FULL_TIME", "CONTRACT"],
          active: true,
        },
      });
      leaveTypeRecords.push({
        id: record.id,
        code: record.code,
        name: record.name,
        unit: record.unit as "DAY" | "HOUR",
        annualQuota: template.annualQuota,
        accrualMethod: template.accrualMethod,
      });
    }

    // Leave balances + ledger
    const anchor = dayOnly(ctx.anchor);
    const years = [anchor.getUTCFullYear() - 1, anchor.getUTCFullYear()];
    const employees = tenantOrg.employees;
    const balanceRows: Prisma.LeaveBalanceCreateManyInput[] = [];
    for (const employee of employees) {
      for (const year of years) {
        for (const leaveType of leaveTypeRecords) {
          const key = `leave-bal:${tenant.code}:${employee.id}:${leaveType.id}:${year}`;
          const quota = Number(leaveType.annualQuota ?? 0);
          const granted =
            leaveType.code === "ANNUAL" ? quota : quota > 0 ? quota : 0;
          const used = Math.min(
            granted,
            granted > 0
              ? seedInt(
                  `${key}:used`,
                  0,
                  Math.max(0, Math.floor(granted * 0.45)),
                )
              : 0,
          );
          const pending = Math.min(
            granted - used,
            granted > 0
              ? seedInt(
                  `${key}:pending`,
                  0,
                  Math.max(0, Math.floor((granted - used) * 0.3)),
                )
              : 0,
          );
          const carried =
            leaveType.code === "ANNUAL" &&
            year === anchor.getUTCFullYear() &&
            seedChance(`${key}:carry`, 0.5)
              ? 2
              : 0;
          const expired =
            leaveType.code === "ANNUAL" && year === years[0] ? 1 : 0;
          balanceRows.push({
            id: sid(`seed:${key}`),
            tenantId: tenant.tenantId,
            employeeId: employee.id,
            leaveTypeId: leaveType.id,
            periodYear: year,
            opening: 0,
            granted,
            carriedForward: carried,
            used,
            pending,
            expired,
            version: 0,
            createdAt: dateAtUtcForYear(year, 1, 1),
            updatedAt: anchor,
          });
        }
      }
    }
    await insertBatches(balanceRows, (batch) =>
      ctx.prisma.leaveBalance.createMany({ data: batch, skipDuplicates: true }),
    );
    const allBalances = await ctx.prisma.leaveBalance.findMany({
      where: { tenantId: tenant.tenantId },
      select: {
        id: true,
        employeeId: true,
        leaveTypeId: true,
        periodYear: true,
        granted: true,
        used: true,
        pending: true,
        expired: true,
        carriedForward: true,
      },
    });
    const ledgerRows: Prisma.LeaveBalanceLedgerCreateManyInput[] = [];
    for (const balance of allBalances) {
      const key = `leave-ledger:${tenant.code}:${balance.id}`;
      const grantDate = dateAtUtcForYear(balance.periodYear, 1, 2);
      if (Number(balance.granted) > 0) {
        ledgerRows.push({
          id: sid(`seed:${key}:grant`),
          tenantId: tenant.tenantId,
          balanceId: balance.id,
          employeeId: balance.employeeId,
          leaveTypeId: balance.leaveTypeId,
          delta: balance.granted,
          bucket: "GRANTED",
          reason: "GRANT",
          referenceType: "SEED",
          referenceId: balance.id,
          createdAt: grantDate,
        });
      }
      if (Number(balance.carriedForward) > 0) {
        ledgerRows.push({
          id: sid(`seed:${key}:carry`),
          tenantId: tenant.tenantId,
          balanceId: balance.id,
          employeeId: balance.employeeId,
          leaveTypeId: balance.leaveTypeId,
          delta: balance.carriedForward,
          bucket: "CARRIED_FORWARD",
          reason: "CARRY_FORWARD",
          referenceType: "SEED",
          referenceId: balance.id,
          createdAt: addDays(grantDate, 2),
        });
      }
      if (Number(balance.used) > 0) {
        ledgerRows.push({
          id: sid(`seed:${key}:used`),
          tenantId: tenant.tenantId,
          balanceId: balance.id,
          employeeId: balance.employeeId,
          leaveTypeId: balance.leaveTypeId,
          delta: `-${balance.used.toString()}`,
          bucket: "USED",
          reason: "CONSUME",
          referenceType: "SEED",
          referenceId: balance.id,
          createdAt: addDays(grantDate, 30),
        });
      }
      if (Number(balance.pending) > 0) {
        ledgerRows.push({
          id: sid(`seed:${key}:pending`),
          tenantId: tenant.tenantId,
          balanceId: balance.id,
          employeeId: balance.employeeId,
          leaveTypeId: balance.leaveTypeId,
          delta: `-${balance.pending.toString()}`,
          bucket: "PENDING",
          reason: "RESERVE",
          referenceType: "SEED",
          referenceId: balance.id,
          createdAt: addDays(grantDate, 20),
        });
      }
      if (Number(balance.expired) > 0) {
        ledgerRows.push({
          id: sid(`seed:${key}:expired`),
          tenantId: tenant.tenantId,
          balanceId: balance.id,
          employeeId: balance.employeeId,
          leaveTypeId: balance.leaveTypeId,
          delta: `-${balance.expired.toString()}`,
          bucket: "EXPIRED",
          reason: "EXPIRE",
          referenceType: "SEED",
          referenceId: balance.id,
          createdAt: dateAtUtcForYear(balance.periodYear, 4, 1),
        });
      }
    }
    const currentYear = anchor.getUTCFullYear();
    const currentMonthKey = `${currentYear}-${String(anchor.getUTCMonth() + 1).padStart(2, "0")}`;
    for (const balance of allBalances) {
      if (balance.periodYear !== currentYear) continue;
      const leaveType = leaveTypeRecords.find(
        (t) => t.id === balance.leaveTypeId,
      );
      if (!leaveType) continue;
      const baseKey = `leave-marker:${tenant.code}:${balance.id}`;
      if (
        (leaveType.accrualMethod === "MONTHLY" ||
          leaveType.accrualMethod === "ANNUAL_GRANT") &&
        Number(leaveType.annualQuota ?? 0) > 0
      ) {
        const periodKey =
          leaveType.accrualMethod === "MONTHLY"
            ? currentMonthKey
            : String(currentYear);
        ledgerRows.push({
          id: sid(`seed:${baseKey}:accrual`),
          tenantId: tenant.tenantId,
          balanceId: balance.id,
          employeeId: balance.employeeId,
          leaveTypeId: balance.leaveTypeId,
          delta: 0,
          bucket: "GRANT",
          reason: "Seeded accrual marker",
          referenceType: "LEAVE_ACCRUAL",
          referenceId: periodKey,
          createdAt: anchor,
        });
      }
      ledgerRows.push({
        id: sid(`seed:${baseKey}:expiry`),
        tenantId: tenant.tenantId,
        balanceId: balance.id,
        employeeId: balance.employeeId,
        leaveTypeId: balance.leaveTypeId,
        delta: 0,
        bucket: "EXPIRE",
        reason: "Seeded expiry marker",
        referenceType: "LEAVE_CARRY_FORWARD_EXPIRY",
        referenceId: `${currentYear}-03-31`,
        createdAt: anchor,
      });
      ledgerRows.push({
        id: sid(`seed:${baseKey}:carry`),
        tenantId: tenant.tenantId,
        balanceId: balance.id,
        employeeId: balance.employeeId,
        leaveTypeId: balance.leaveTypeId,
        delta: 0,
        bucket: "CARRY_FORWARD",
        reason: "Seeded carry-forward marker",
        referenceType: "LEAVE_CARRY_FORWARD",
        referenceId: `${currentYear - 1}->${currentYear}`,
        createdAt: anchor,
      });
    }
    await insertBatches(ledgerRows, (batch) =>
      ctx.prisma.leaveBalanceLedger.createMany({
        data: batch,
        skipDuplicates: true,
      }),
    );

    // Leave requests + workflows
    const requestCount =
      tenant.code === "STC" ? 180 : tenant.code === "TCN" ? 50 : 25;
    const statuses = [
      "APPROVED",
      "APPROVED",
      "APPROVED",
      "IN_REVIEW",
      "SUBMITTED",
      "REJECTED",
      "RETURNED",
      "CANCELLED",
      "COMPLETED",
      "DRAFT",
    ] as const;
    const eligible = employees.filter(
      (e) => !["TERMINATED", "ARCHIVED"].includes(e.status),
    );
    const requests: Prisma.LeaveRequestCreateManyInput[] = [];
    for (let i = 0; i < requestCount; i += 1) {
      const employee = eligible[(i * 13 + 7) % Math.max(1, eligible.length)]!;
      if (!employee.userId) continue;
      const leaveType =
        leaveTypeRecords[(i * 5 + 1) % leaveTypeRecords.length]!;
      const status = statuses[(i * 7 + 3) % statuses.length]!;
      const key = `leave-req:${tenant.code}:${i}`;
      const startOffset =
        status === "DRAFT" || status === "SUBMITTED" || status === "IN_REVIEW"
          ? seedInt(`${key}:offset`, -10, 30)
          : seedInt(`${key}:offset`, -220, -10);
      const startDate = addDays(anchor, startOffset);
      const lengthDays = seedPick(`${key}:length`, [1, 1, 2, 3, 3, 5, 5, 0.5]);
      const endDate = addDays(
        startDate,
        Math.max(0, Math.ceil(lengthDays) - 1),
      );
      const id = sid(`seed:${key}`);
      const workflowStatus =
        status === "APPROVED" || status === "COMPLETED"
          ? "APPROVED"
          : status === "REJECTED"
            ? "REJECTED"
            : status === "RETURNED"
              ? "RETURNED"
              : status === "CANCELLED"
                ? "CANCELLED"
                : status === "DRAFT"
                  ? "DRAFT"
                  : status === "SUBMITTED"
                    ? "SUBMITTED"
                    : "IN_REVIEW";
      const workflowInstanceId =
        status === "DRAFT"
          ? null
          : await seedWorkflowForEntity(ctx, {
              tenant,
              type: "LEAVE_REQUEST",
              entityType: "LeaveRequest",
              entityId: id,
              status: workflowStatus,
              requestedBy: employee.userId,
              approverUserId: tenantOrg.hrdUserId ?? employee.userId,
              companyId: tenant.companyId,
              startedAt: addDays(startDate, -2),
              comment: "Seeded leave request workflow",
            });
      const decided = ["APPROVED", "REJECTED", "COMPLETED"].includes(status);
      requests.push({
        id,
        tenantId: tenant.tenantId,
        employeeId: employee.id,
        leaveTypeId: leaveType.id,
        startDate,
        endDate,
        daysRequested: String(lengthDays),
        reason: seedPick(`${key}:reason`, [
          "Family event",
          "Medical rest",
          "Annual holiday",
          "Personal matters",
          "Study exam",
          "Bereavement",
        ]),
        attachmentDocumentId: null,
        status,
        workflowInstanceId,
        requestedBy: employee.userId,
        decidedAt: decided ? addDays(startDate, -1) : null,
        cancelledAt: status === "CANCELLED" ? addDays(startDate, -3) : null,
        createdAt: addDays(startDate, -2),
        updatedAt: decided ? addDays(startDate, -1) : addDays(startDate, -2),
      });
    }
    await insertBatches(requests, (batch) =>
      ctx.prisma.leaveRequest.createMany({ data: batch, skipDuplicates: true }),
    );
    console.log(
      `[seed] ${tenant.code}: attendance/leave seeded (${employees.length} employees, ${leaveTypeRecords.length} leave types)`,
    );
  }
}

function dateAtUtcForYear(year: number, month: number, day: number): Date {
  return new Date(Date.UTC(year, month - 1, day));
}
